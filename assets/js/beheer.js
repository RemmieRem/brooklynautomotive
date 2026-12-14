/* Beheerportaal: inloggen en uitloggen met Supabase Auth, en auto's toevoegen, aanpassen en verwijderen.
   Het verbergen van schermen is geen beveiliging; die zit in de toegangsregels (RLS) van de database. */

const melding = document.getElementById("melding");
const formulier = document.getElementById("inlog-formulier");
const beheer = document.getElementById("beheer");
const autoFormulier = document.getElementById("auto-formulier");
const opslagMelding = document.getElementById("opslag-melding");
const aanbod = document.getElementById("aanbod");
const aanbodMelding = document.getElementById("aanbod-melding");
const aanbodLijst = document.getElementById("aanbod-lijst");
const fotoLijst = document.getElementById("huidige-fotos");
const annuleerKnop = document.getElementById("annuleren");
const kentekenMelding = document.getElementById("kenteken-melding");

const STATUSSEN = { concept: "Concept", beschikbaar: "Beschikbaar", gereserveerd: "Gereserveerd", verkocht: "Verkocht", gearchiveerd: "Gearchiveerd" };
// Deel van de foto-URL waarachter het pad in de opslag staat.
const BUCKET_URL = "/storage/v1/object/public/autofotos/";

let autos = [];
let bewerkt = null; // de auto die wordt aangepast; null = nieuwe auto
let gekozenFotos = []; // huidige foto's van die auto, in de gewenste volgorde
let uitRdw = {}; // wat het laatste kenteken heeft ingevuld

// Langste zijde en JPEG-kwaliteit van een foto na verkleinen.
const FOTO_MAX = 1600;
const FOTO_KWALITEIT = 0.82;

// RDW schrijft alles in hoofdletters. Woorden met cijfers en korte modelnamen (UP, KA) blijven zo.
const hoofdletters = (tekst, vanaf) => tekst.replace(/[\p{L}\d]+/gu, (woord) =>
  woord.length < vanaf || /\d/.test(woord) || /^(BMW|BYD|DS|GMC|MG)$/.test(woord)
    ? woord : woord[0] + woord.slice(1).toLowerCase());

// Merk, model, bouwjaar en brandstof bij een kenteken uit RDW Open Data; null als het onbekend is.
async function zoekRdw(kenteken) {
  const [voertuigen, brandstoffen] = await Promise.all(["m9d7-ebf2", "8ys7-d773"].map(async (set) => {
    const antwoord = await fetch(`https://opendata.rdw.nl/resource/${set}.json?kenteken=${kenteken}`,
      { signal: AbortSignal.timeout(8000) });
    if (!antwoord.ok) throw new Error(`RDW gaf ${antwoord.status}`);
    return antwoord.json();
  }));
  if (!voertuigen.length) return null;
  const { merk = "", handelsbenaming = "", datum_eerste_toelating: toelating = "" } = voertuigen[0];
  const soorten = brandstoffen.map((b) => b.brandstof_omschrijving);
  let brandstof = soorten.join(" / ");
  if (soorten.includes("Waterstof")) brandstof = "Waterstof";
  else if (soorten.includes("Elektriciteit")) brandstof = soorten.length > 1 ? "Hybride" : "Elektrisch";
  return {
    merk: hoofdletters(merk, 2),
    // Soms staat het merk ook voor de modelnaam.
    model: hoofdletters(handelsbenaming.startsWith(`${merk} `) ? handelsbenaming.slice(merk.length + 1) : handelsbenaming, 4),
    bouwjaar: toelating.slice(0, 4),
    brandstof,
  };
}

// Vult het toevoegformulier na het invullen van een kenteken. Alles blijft aanpasbaar.
async function vulIn() {
  const schoon = () => autoFormulier.kenteken.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const kenteken = schoon();
  kentekenMelding.textContent = "";
  // Bij aanpassen niets overschrijven.
  if (bewerkt || !kenteken) return;
  kentekenMelding.textContent = "Gegevens ophalen…";
  let gegevens = null;
  let tekst = "Kenteken niet gevonden bij de RDW. Vul de gegevens zelf in.";
  try {
    if (kenteken.length === 6) gegevens = await zoekRdw(kenteken);
    if (gegevens) tekst = "Gegevens ingevuld vanuit de RDW. Controleer ze en pas ze zo nodig aan.";
  } catch (fout) {
    console.warn(fout);
    tekst = "De RDW is nu niet bereikbaar. Vul de gegevens zelf in.";
  }
  // Intussen een ander kenteken ingevuld, of het formulier leeggemaakt: dit antwoord telt niet meer.
  if (bewerkt || schoon() !== kenteken) return;
  for (const naam of ["merk", "model", "bouwjaar", "brandstof"]) {
    const veld = autoFormulier.elements[naam];
    // Wat van een vorig kenteken kwam en niet is aangepast, mag niet blijven staan.
    if (gegevens?.[naam]) veld.value = gegevens[naam];
    else if (veld.value === uitRdw[naam]) veld.value = "";
  }
  uitRdw = gegevens ?? {};
  kentekenMelding.textContent = tekst;
}

function meld(tekst) {
  melding.textContent = tekst;
}

// Zonder gebruiker het inlogformulier, met gebruiker het beheer.
function toon(gebruiker) {
  formulier.hidden = Boolean(gebruiker);
  beheer.hidden = !gebruiker;
  autoFormulier.hidden = !gebruiker;
  aanbod.hidden = !gebruiker;
  if (!gebruiker) {
    bewerk(null);
    autos = [];
    aanbodLijst.replaceChildren();
    opslagMelding.textContent = aanbodMelding.textContent = "";
  }
  document.getElementById("gebruiker").textContent = gebruiker?.email ?? "";
}

// Verkleint een foto in de browser tot een JPEG, met de stand van de telefoon verwerkt.
async function verklein(bestand) {
  const beeld = await createImageBitmap(bestand, { imageOrientation: "from-image" });
  const schaal = Math.min(1, FOTO_MAX / Math.max(beeld.width, beeld.height));
  const doek = document.createElement("canvas");
  doek.width = Math.round(beeld.width * schaal);
  doek.height = Math.round(beeld.height * schaal);
  doek.getContext("2d").drawImage(beeld, 0, 0, doek.width, doek.height);
  beeld.close();
  const klein = await new Promise((klaar) => doek.toBlob(klaar, "image/jpeg", FOTO_KWALITEIT));
  if (!klein) throw new Error("Verkleinen mislukt");
  return klein;
}

// Verkleint en uploadt foto's en geeft hun openbare URL's terug.
// Elk geprobeerd pad komt in `paden`, zodat een mislukte poging kan worden opgeruimd.
async function upload(db, id, bestanden, paden) {
  const urls = [];
  for (const [i, bestand] of bestanden.entries()) {
    opslagMelding.textContent = `Foto ${i + 1} van ${bestanden.length} uploaden…`;
    let klein;
    try {
      klein = await verklein(bestand);
    } catch (oorzaak) {
      throw Object.assign(new Error("Foto onleesbaar", { cause: oorzaak }), {
        uitleg: `De foto "${bestand.name}" kan niet worden gelezen. Kies een andere foto.`,
      });
    }
    const pad = `${id}/${crypto.randomUUID()}.jpg`;
    paden.push(pad);
    const { error } = await db.storage.from("autofotos").upload(pad, klein, { contentType: "image/jpeg" });
    if (error) throw error;
    urls.push(db.storage.from("autofotos").getPublicUrl(pad).data.publicUrl);
  }
  return urls;
}

// Pad in de opslag bij een foto-URL; null voor foto's die daar niet staan.
function opslagPad(src) {
  const deel = src.split(BUCKET_URL)[1];
  return deel ? decodeURIComponent(deel) : null;
}

// Eerst de foto's, dan pas de auto: zo staat hij niet zonder foto's op de site.
// Mislukt er iets, dan wordt alles van deze poging weer weggehaald.
async function voegToe(db, velden, bestanden) {
  const id = crypto.randomUUID();
  const titel = `${velden.merk} ${velden.model}`;
  const paden = [];
  let autoGemaakt = false;
  try {
    const urls = await upload(db, id, bestanden, paden);
    const fotos = urls.map((src, i) => ({ auto_id: id, src, alt: `${titel}, foto ${i + 1}`, volgorde: i }));
    opslagMelding.textContent = "Auto opslaan…";
    autoGemaakt = true; // ook opruimen als alleen het antwoord verloren gaat
    let { error } = await db.from("autos").insert({ id, ...velden });
    if (!error) ({ error } = await db.from("fotos").insert(fotos));
    if (error) throw error;
  } catch (fout) {
    // Foto-rijen verdwijnen mee met de auto (on delete cascade).
    if (autoGemaakt) await db.from("autos").delete().eq("id", id);
    if (paden.length) await db.storage.from("autofotos").remove(paden);
    throw fout;
  }
  return id;
}

// Nieuwe foto's komen achter de huidige. Weggehaalde foto's verdwijnen pas als laatste,
// zodat de auto bij een fout halverwege niet zonder foto's komt te staan.
async function werkBij(db, auto, velden, houden, bestanden) {
  const titel = `${velden.merk} ${velden.model}`;
  // Zelfgemaakte fotobeschrijvingen volgen de naam en volgorde; andere blijven staan.
  const oudeAlt = `${auto.merk} ${auto.model}, foto `;
  const alt = (foto, i) => (!foto.alt || foto.alt.startsWith(oudeAlt) ? `${titel}, foto ${i + 1}` : foto.alt);
  const paden = [];
  let deels = false;
  try {
    const urls = await upload(db, auto.id, bestanden, paden);
    opslagMelding.textContent = "Auto opslaan…";
    // single(): geeft een fout als de auto intussen ergens anders is verwijderd.
    let { error } = await db.from("autos").update(velden).eq("id", auto.id).select("id").single();
    if (error) throw error;
    deels = true;
    if (urls.length) {
      ({ error } = await db.from("fotos").insert(urls.map((src, i) => (
        { auto_id: auto.id, src, alt: `${titel}, foto ${houden.length + i + 1}`, volgorde: houden.length + i }
      ))));
      if (error) throw error;
      paden.length = 0; // nu in gebruik: niet meer opruimen
    }
    for (const [i, foto] of houden.entries()) {
      ({ error } = await db.from("fotos").update({ volgorde: i, alt: alt(foto, i) }).eq("id", foto.id));
      if (error) throw error;
    }
    const weg = auto.fotos.filter((f) => !houden.includes(f));
    if (weg.length) {
      ({ error } = await db.from("fotos").delete().in("id", weg.map((f) => f.id)));
      if (error) throw error;
      const bestandenWeg = weg.map((f) => opslagPad(f.src)).filter(Boolean);
      if (bestandenWeg.length) {
        ({ error } = await db.storage.from("autofotos").remove(bestandenWeg));
        if (error) throw error;
      }
    }
  } catch (fout) {
    if (paden.length) await db.storage.from("autofotos").remove(paden);
    fout.deels = deels;
    throw fout;
  }
}

// Eerst de bestanden, dan de auto: mislukt het halverwege, dan staat de auto er nog
// en kan verwijderen opnieuw. De foto-rijen verdwijnen mee met de auto.
async function verwijder(db, auto) {
  const map = await db.storage.from("autofotos").list(auto.id, { limit: 1000 });
  if (map.error) throw map.error;
  const paden = new Set([
    ...map.data.map((bestand) => `${auto.id}/${bestand.name}`),
    ...auto.fotos.map((f) => opslagPad(f.src)).filter(Boolean),
  ]);
  if (paden.size) {
    const { error } = await db.storage.from("autofotos").remove([...paden]);
    if (error) throw error;
  }
  const { error } = await db.from("autos").delete().eq("id", auto.id).select("id").single();
  if (error) throw error;
}

function maak(tag, eigenschappen = {}, ...kinderen) {
  const element = Object.assign(document.createElement(tag), eigenschappen);
  element.append(...kinderen);
  return element;
}

function knop(tekst, actie, klasse = "btn-donker") {
  return maak("button", { type: "button", className: `btn btn-klein ${klasse}`, textContent: tekst, onclick: actie });
}

// Huidige foto's in het formulier. Wijzigingen gaan pas in bij Opslaan.
function toonFotos() {
  fotoLijst.hidden = !gekozenFotos.length;
  fotoLijst.replaceChildren(...gekozenFotos.map((foto, i) => {
    const hoofd = knop("Als hoofdfoto", () => {
      gekozenFotos = [foto, ...gekozenFotos.filter((f) => f !== foto)];
      toonFotos();
    });
    const weg = knop("Foto weg", () => {
      gekozenFotos = gekozenFotos.filter((f) => f !== foto);
      toonFotos();
    });
    return maak("li", {},
      maak("img", { src: foto.src, alt: foto.alt || `Foto ${i + 1}` }),
      i ? hoofd : maak("strong", { textContent: "Hoofdfoto" }),
      weg);
  }));
}

// Zet het formulier op het aanpassen van een auto, of met null terug op toevoegen.
function bewerk(auto) {
  bewerkt = auto;
  autoFormulier.reset();
  uitRdw = {};
  kentekenMelding.textContent = "";
  const titel = auto ? `${auto.merk} ${auto.model} aanpassen` : "Auto toevoegen";
  document.getElementById("formulier-titel").textContent = titel;
  document.getElementById("fotos-label").textContent = auto ? "Foto's toevoegen" : "Foto's (de eerste is de hoofdfoto)";
  document.getElementById("extra-velden").hidden = !auto;
  annuleerKnop.hidden = !auto;
  autoFormulier.fotos.required = !auto;
  gekozenFotos = auto ? [...auto.fotos] : [];
  toonFotos();
  if (!auto) return;
  for (const [naam, waarde] of Object.entries(auto)) {
    const veld = autoFormulier.elements[naam];
    if (!veld || naam === "fotos") continue;
    if (veld.type === "checkbox") veld.checked = waarde;
    else {
      const tekst = Array.isArray(waarde) ? waarde.join("\n") : String(waarde ?? "");
      // Een waarde die niet in de keuzelijst staat, mag niet stilletjes verloren gaan.
      if (veld.options && tekst && ![...veld.options].some((o) => o.value === tekst)) veld.add(new Option(tekst));
      veld.value = tekst;
    }
  }
}

// Ook langer dan 2 weken verkochte auto's: die verbergt alleen de site.
async function laadAanbod(db) {
  const { data, error } = await db.from("autos")
    .select("*,fotos(id,src,alt,volgorde)")
    .order("toegevoegd", { ascending: false })
    .order("volgorde", { referencedTable: "fotos" })
    .order("id", { referencedTable: "fotos" });
  if (error) {
    console.error(error);
    aanbodMelding.textContent = "Het aanbod kan niet worden geladen. Ververs de pagina.";
    return;
  }
  autos = data;
  aanbodMelding.textContent = autos.length ? "" : "Er staan nog geen auto's in het aanbod.";
  aanbodLijst.replaceChildren(...autos.map((auto) => {
    const naam = `${auto.merk} ${auto.model}`;
    const verkochtOp = auto.status === "verkocht" && auto.verkocht_op
      ? ` op ${new Date(`${auto.verkocht_op}T00:00`).toLocaleDateString("nl-NL")}` : "";
    const aanpassen = knop("Aanpassen", () => {
      opslagMelding.textContent = "";
      bewerk(auto);
      autoFormulier.scrollIntoView();
    });
    const weg = knop("Verwijderen", async () => {
      if (!window.confirm(`${naam} en alle foto's definitief verwijderen?`)) return;
      bezig(true);
      aanbodMelding.textContent = "Verwijderen…";
      let uitkomst = `${naam} is verwijderd.`;
      try {
        await verwijder(db, auto);
        if (bewerkt?.id === auto.id) bewerk(null);
        opslagMelding.textContent = "";
      } catch (fout) {
        console.error(fout);
        uitkomst = "Verwijderen is niet gelukt. Controleer de internetverbinding en probeer het opnieuw.";
      }
      await laadAanbod(db);
      aanbodMelding.textContent = uitkomst;
      bezig(false);
    }, "btn-omlijnd");
    aanpassen.setAttribute("aria-label", `${naam} aanpassen`);
    weg.setAttribute("aria-label", `${naam} verwijderen`);
    return maak("li", {},
      maak("strong", { textContent: naam }),
      maak("span", { textContent: [auto.kenteken, `${STATUSSEN[auto.status]}${verkochtOp}`].filter(Boolean).join(" · ") }),
      aanpassen, weg);
  }));
}

// Tijdens opslaan of verwijderen niets anders laten starten.
function bezig(ja) {
  autoFormulier.querySelector("fieldset").disabled = ja;
  aanbodLijst.inert = ja;
}

async function start() {
  if (!window.supabase) {
    meld("Het beheer kan niet laden. Controleer de internetverbinding en ververs de pagina.");
    return;
  }
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  formulier.addEventListener("submit", async (e) => {
    e.preventDefault();
    const knop = formulier.querySelector("button");
    knop.disabled = true;
    meld("");
    const { data, error } = await db.auth.signInWithPassword({
      email: formulier.email.value.trim(),
      password: formulier.wachtwoord.value,
    });
    knop.disabled = false;
    if (error) {
      meld(error.code === "invalid_credentials"
        ? "E-mailadres of wachtwoord klopt niet."
        : "Inloggen lukt nu niet. Controleer de internetverbinding en probeer het later opnieuw.");
      return;
    }
    formulier.reset();
    toon(data.user);
    laadAanbod(db);
  });

  autoFormulier.kenteken.addEventListener("change", vulIn);

  annuleerKnop.addEventListener("click", () => {
    opslagMelding.textContent = "";
    bewerk(null);
  });

  autoFormulier.addEventListener("submit", async (e) => {
    e.preventDefault();
    const invoer = new FormData(autoFormulier);
    const tekst = (naam) => invoer.get(naam).trim();
    const velden = {
      kenteken: tekst("kenteken").toUpperCase(),
      merk: tekst("merk"),
      model: tekst("model"),
      bouwjaar: Number(tekst("bouwjaar")),
      brandstof: tekst("brandstof"),
      kilometerstand: Number(tekst("kilometerstand")),
      transmissie: tekst("transmissie"),
      prijs: Number(tekst("prijs")),
      beschrijving: tekst("beschrijving"),
    };
    if (!velden.merk || !velden.model) {
      opslagMelding.textContent = "Vul merk en model in.";
      return;
    }
    const bestanden = [...autoFormulier.fotos.files];
    const auto = bewerkt;
    if (auto) {
      if (!gekozenFotos.length && !bestanden.length) {
        opslagMelding.textContent = "Een auto heeft minstens één foto nodig.";
        return;
      }
      const getalOfLeeg = (naam) => (tekst(naam) ? Number(tekst(naam)) : null);
      Object.assign(velden, {
        status: tekst("status"),
        uitgelicht: invoer.has("uitgelicht"),
        uitvoering: tekst("uitvoering"),
        carrosserie: tekst("carrosserie"),
        kleur: tekst("kleur"),
        vermogen_pk: getalOfLeeg("vermogen_pk"),
        deuren: getalOfLeeg("deuren"),
        opties: tekst("opties").split("\n").map((o) => o.trim()).filter(Boolean),
        // De verkoopdatum blijft staan zolang de auto verkocht is ('sv-SE' geeft jjjj-mm-dd).
        verkocht_op: tekst("status") === "verkocht"
          ? auto.verkocht_op ?? new Date().toLocaleDateString("sv-SE")
          : null,
      });
    }
    bezig(true);
    try {
      let id = auto?.id;
      if (auto) await werkBij(db, auto, velden, gekozenFotos, bestanden);
      else id = await voegToe(db, velden, bestanden);
      bewerk(null);
      const link = maak("a", { href: `auto.html?id=${encodeURIComponent(id)}`, textContent: "Bekijk op de site" });
      opslagMelding.replaceChildren(
        `${velden.merk} ${velden.model} ${auto ? "is opgeslagen" : "staat op de site"}. `, link);
      await laadAanbod(db);
    } catch (fout) {
      console.error(fout);
      opslagMelding.textContent = fout.uitleg
        ?? "Opslaan is niet gelukt. Controleer de internetverbinding en probeer het opnieuw.";
      // Deels opgeslagen: opnieuw beginnen vanaf wat er nu in de database staat.
      if (fout.deels) {
        await laadAanbod(db);
        bewerk(autos.find((a) => a.id === auto.id) ?? null);
        opslagMelding.textContent = "Niet alles is opgeslagen. Controleer de gegevens en foto's en probeer het opnieuw.";
      }
    }
    bezig(false);
  });

  document.getElementById("uitloggen").addEventListener("click", async () => {
    meld("");
    // 'local': alleen dit apparaat uitloggen.
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) meld("Uitloggen is niet gelukt. Probeer het opnieuw.");
  });

  // Ook als de sessie verloopt of in een ander tabblad wordt uitgelogd.
  db.auth.onAuthStateChange((gebeurtenis) => {
    if (gebeurtenis === "SIGNED_OUT") toon(null);
  });

  // getUser vraagt de server of de opgeslagen sessie echt is; zonder sessie is er geen verzoek.
  const { data } = await db.auth.getUser();
  meld("");
  toon(data.user);
  if (data.user) laadAanbod(db);
}

start();
