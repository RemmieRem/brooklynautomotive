// Controleert alle pagina's op scriptfouten en horizontaal scrollen.
// Gebruik: node tools/controle.mjs   (Node 22+ en Edge of Chrome, verder niets)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, sep } from "node:path";
import { setTimeout as wacht } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const BREEDTES = [320, 375, 1366];
const MAP = fileURLToPath(new URL("..", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
};

const browser = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((pad) => pad && existsSync(pad));
if (!browser) {
  console.error("Geen Edge of Chrome gevonden. Zet het pad in de omgevingsvariabele BROWSER.");
  process.exit(2);
}

// Het aanbod komt uit Supabase. De controle beantwoordt die vraag zelf met de voorbeeldauto's uit
// data/autos.json (en een keer met niets), zodat de uitslag niet afhangt van wat er in de database staat.
const { autos } = JSON.parse(await readFile(join(MAP, "data/autos.json"), "utf8"));
const AANBOD = { "index.html": "[data-uitgelicht]", "occasions.html": "#occasions-lijst", "auto.html": "#auto-detail" };

// Alle pagina's; de pagina's met auto's ook met een leeg aanbod.
const paginas = (await readdir(MAP))
  .filter((naam) => naam.endsWith(".html"))
  .flatMap((naam) => {
    const adres = naam === "auto.html" ? `${naam}?id=${encodeURIComponent(autos[0].id)}` : naam;
    const vol = { naam, adres, aanbod: autos };
    return naam in AANBOD ? [vol, { naam, adres, aanbod: [] }] : [vol];
  });

const server = createServer(async (vraag, antwoord) => {
  try {
    const pad = join(MAP, decodeURIComponent(new URL(vraag.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!pad.startsWith(MAP.endsWith(sep) ? MAP : MAP + sep)) throw new Error("buiten de site");
    const inhoud = await readFile(pad);
    antwoord.writeHead(200, { "Content-Type": TYPES[extname(pad)] || "application/octet-stream" }).end(inhoud);
  } catch {
    antwoord.writeHead(404).end();
  }
});
await new Promise((klaar) => server.listen(0, "127.0.0.1", klaar));
const basis = `http://127.0.0.1:${server.address().port}/`;

// Browser zonder venster starten en aansturen via het DevTools-protocol.
const profiel = await mkdtemp(join(tmpdir(), "controle-"));
const proces = spawn(browser, [
  "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profiel}`,
  "--no-first-run", "--hide-scrollbars",
  "--edge-skip-compat-layer-relaunch", // anders start Edge zichzelf opnieuw en zijn we hem kwijt
  ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
]);
const adres = await new Promise((klaar, fout) => {
  let uitvoer = "";
  proces.stderr.on("data", (stuk) => {
    const gevonden = (uitvoer += stuk).match(/DevTools listening on (ws:\S+)/);
    if (gevonden) klaar(gevonden[1]);
  });
  proces.on("exit", () => fout(new Error(`De browser stopte direct:\n${uitvoer}`)));
  setTimeout(() => fout(new Error("De browser reageert niet")), 20000).unref();
});

const socket = new WebSocket(adres);
await new Promise((klaar, fout) => { socket.onopen = klaar; socket.onerror = fout; });

const openVragen = new Map();
let nummer = 0;
let fouten = [];
let geladen = () => {};
let aanbod = [];
socket.onmessage = ({ data }) => {
  const { id, result, error, method, params, sessionId } = JSON.parse(data);
  if (id) {
    const { klaar, fout } = openVragen.get(id);
    openVragen.delete(id);
    if (error) fout(new Error(error.message));
    else klaar(result);
  } else if (method === "Fetch.requestPaused") {
    stuur("Fetch.fulfillRequest", {
      requestId: params.requestId,
      responseCode: 200,
      responseHeaders: [
        { name: "Content-Type", value: "application/json" },
        { name: "Access-Control-Allow-Origin", value: "*" },
        { name: "Access-Control-Allow-Headers", value: "apikey" },
      ],
      body: Buffer.from(JSON.stringify(aanbod)).toString("base64"),
    }, sessionId).catch((fout) => fouten.push(`nepaanbod: ${fout.message}`));
  } else if (method === "Page.loadEventFired") {
    geladen();
  } else if (method === "Runtime.exceptionThrown") {
    const d = params.exceptionDetails;
    fouten.push(`scriptfout: ${(d.exception?.description || d.text).split("\n")[0]}`);
  } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
    fouten.push(`console.error: ${params.args.map((a) => a.value ?? a.description).join(" ").split("\n")[0]}`);
  } else if (method === "Log.entryAdded" && params.entry.level === "error") {
    fouten.push(`consolefout: ${params.entry.text} ${params.entry.url || ""}`.trim());
  }
};
const stuur = (method, params = {}, sessionId) => new Promise((klaar, fout) => {
  openVragen.set(++nummer, { klaar, fout });
  socket.send(JSON.stringify({ id: nummer, method, params, sessionId }));
});

let mislukt = 0;
try {
  for (const pagina of paginas) {
    const omschrijving = `${pagina.adres}${pagina.aanbod.length ? "" : " zonder auto's"}`;
    aanbod = pagina.aanbod;
    for (const breedte of BREEDTES) {
      // Per controle een nieuw tabblad, zodat meldingen niet doorlekken naar de volgende.
      const { targetId } = await stuur("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await stuur("Target.attachToTarget", { targetId, flatten: true });
      const tab = (method, params) => stuur(method, params, sessionId);
      for (const deel of ["Page", "Runtime", "Log"]) await tab(`${deel}.enable`);
      await tab("Fetch.enable", { patterns: [{ urlPattern: "*/rest/v1/autos*" }] });
      await tab("Emulation.setDeviceMetricsOverride", { width: breedte, height: 800, deviceScaleFactor: 1, mobile: false });

      fouten = [];
      const laden = new Promise((klaar) => (geladen = klaar));
      await tab("Page.navigate", { url: basis + pagina.adres });
      const opTijd = await Promise.race([laden.then(() => true), wacht(15000, false, { ref: false })]);
      if (!opTijd) fouten.push("pagina laadt niet binnen 15 s");
      await wacht(1000); // tijd voor het script om auto's en reviews te tonen

      // style.css knipt te brede inhoud af (overflow-x: clip); even uitzetten, anders valt het nooit op.
      const { result } = await tab("Runtime.evaluate", {
        expression: `for (const el of [document.documentElement, document.body]) el.style.overflowX = "visible";
          document.documentElement.scrollWidth - document.documentElement.clientWidth`,
        returnByValue: true,
      });
      if (result.value > 0) fouten.push(`horizontaal scrollen: ${result.value} px te breed`);
      if (pagina.naam in AANBOD) {
        const verwacht = `${AANBOD[pagina.naam]} ${pagina.aanbod.length ? ":is(.auto-kaart.klikbaar, .detail-grid)" : ".lijst-leeg"}`;
        const { result: gevonden } = await tab("Runtime.evaluate", {
          expression: `Boolean(document.querySelector(${JSON.stringify(verwacht)}))`,
          returnByValue: true,
        });
        if (!gevonden.value) fouten.push(pagina.aanbod.length ? "de auto's worden niet getoond" : "geen melding bij leeg aanbod");
      }
      await stuur("Target.closeTarget", { targetId });

      console.log(`${fouten.length ? "FOUT" : "goed"}  ${omschrijving} op ${breedte} px`);
      for (const fout of fouten) console.log(`      ${fout}`);
      if (fouten.length) mislukt++;
    }
  }
} finally {
  const gestopt = new Promise((klaar) => proces.once("exit", klaar));
  await stuur("Browser.close").catch(() => proces.kill());
  await gestopt;
  server.close();
  await rm(profiel, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
}

console.log(mislukt ? `\n${mislukt} controle(s) met fouten.` : "\nAlles in orde.");
process.exitCode = mislukt ? 1 : 0;
