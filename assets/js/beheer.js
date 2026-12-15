/* Beheerportaal: inloggen en uitloggen met Supabase Auth, en auto's toevoegen, aanpassen en verwijderen.
   Het verbergen van schermen is geen beveiliging; die zit in de toegangsregels (RLS) van de database. */

const melding = document.getElementById("melding");
const formulier = document.getElementById("inlog-formulier");
const gebruikersMenu = document.getElementById("gebruikersmenu");
const gebruikerKnop = document.getElementById("gebruiker-knop");
const gebruikerPaneel = document.getElementById("gebruiker-paneel");
const uitlogKnop = document.getElementById("uitloggen");
const autoFormulier = document.getElementById("auto-formulier");
const opslagMelding = document.getElementById("opslag-melding");
const aanbod = document.getElementById("aanbod");
const aanbodMelding = document.getElementById("aanbod-melding");
const aanbodLijst = document.getElementById("aanbod-lijst");
const fotoRij = document.getElementById("foto-rij");
const fotoRaster = document.getElementById("foto-raster");
const fotoMelding = document.getElementById("foto-melding");
const annuleerKnop = document.getElementById("annuleren");
const verwijderKnop = document.getElementById("verwijderen");
const kentekenMelding = document.getElementById("kenteken-melding");
const statusBlad = document.getElementById("status-blad");
const toast = document.getElementById("toast");
const toastTekst = document.getElementById("toast-tekst");
const toastKnop = document.getElementById("toast-knop");
const opslaanKnop = document.getElementById("opslaan");
const conceptKnop = document.getElementById("concept");
const publiceerMist = document.getElementById("publiceer-mist");
const advertentieMenu = document.getElementById("advertentie-menu");
const menuPuntjes = document.getElementById("menu-puntjes");
const menuPaneel = document.getElementById("advertentie-paneel");
const archiveerKnop = document.getElementById("archiveren");
const wegBlad = document.getElementById("weg-blad");

// Uitloggen na zoveel tijd zonder aanraking, toetsaanslag of scrol (voor testen tijdelijk op 1 minuut, niet committen).
const INACTIEF_MS = 60 * 60 * 1000;
const WAARSCHUWING_MS = 5 * 60 * 1000; // zo lang van tevoren waarschuwen bij niet-opgeslagen wijzigingen
const ACTIVITEIT_SLEUTEL = "beheer-laatste-activiteit"; // gedeeld tussen tabbladen
const UITGELOGD_TEKST = "Je bent uitgelogd na een uur zonder activiteit";

const STATUSSEN = { concept: "Concept", beschikbaar: "Beschikbaar", gereserveerd: "Gereserveerd", verkocht: "Verkocht", gearchiveerd: "Gearchiveerd" };
// Keuzes in het onderblad. "Publiek" betekent dat bezoekers de auto zien.
const STATUSKEUZES = [
  { status: "beschikbaar", naam: "Beschikbaar", uitleg: "Te koop op de website.", publiek: true },
  { status: "gereserveerd", naam: "Gereserveerd", uitleg: "Blijft op de website, met het label Gereserveerd.", publiek: true },
  { status: "verkocht", naam: "Verkocht", uitleg: "Blijft nog 2 weken op de website als verkocht, daarna in het archief.", publiek: true },
  { status: "gearchiveerd", naam: "Archiveren", uitleg: "Gaat direct van de website. De gegevens blijven bewaard." },
];
// Deel van de foto-URL waarachter het pad in de opslag staat.
const BUCKET_URL = "/storage/v1/object/public/autofotos/";
const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const getal = new Intl.NumberFormat("nl-NL");

let autos = [];
let bewerkt = null; // de auto die wordt aangepast; null = nieuwe auto
// Alle foto's in het formulier, in de gewenste volgorde: opgeslagen foto's van de auto,
// en nieuwe met een `bestand` dat nog geüpload moet worden.
let gekozenFotos = [];
let uitRdw = {}; // wat het laatste kenteken heeft ingevuld
let ingelogd = false;
let vanAanbod = false; // de huidige weergave is vanuit het aanbod geopend
let openHash = ""; // hash van het getoonde formulier
let schoneStand = ""; // het formulier zoals het is opgeslagen
let teruggehouden = false; // terugknop tegengehouden vanwege wijzigingen
let rdw; // het lopende of laatste kentekenverzoek
let naWeggooien; // wat er na "Weggooien" gebeurt

// Langste zijde en JPEG-kwaliteit van een foto na verkleinen.
const FOTO_MAX = 1600;
const FOTO_KWALITEIT = 0.82;
const MAX_FOTOS = 30; // per auto

// RDW schrijft alles in hoofdletters. Woorden met cijfers en korte modelnamen (UP, KA) blijven zo.
const hoofdletters = (tekst, vanaf) => tekst.replace(/[\p{L}\d]+/gu, (woord) =>
  woord.length < vanaf || /\d/.test(woord) || /^(BMW|BYD|DS|GMC|MG)$/.test(woord)
    ? woord : woord[0] + woord.slice(1).toLowerCase());

// Merk, model, bouwjaar, brandstof, carrosserie, kleur, deuren en vermogen bij een kenteken uit RDW Open Data; null als het onbekend is.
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
  // Vermogen: kW van de verbrandingsmotor, anders het elektrische vermogen; 1 kW = 1,36 pk.
  const kw = (naam) => brandstoffen.map((b) => parseFloat(b[naam])).find((n) => n > 0);
  const vermogen = kw("nettomaximumvermogen") ?? kw("netto_max_vermogen_elektrisch");
  const { inrichting = "", eerste_kleur: kleur = "", aantal_deuren: deuren = "" } = voertuigen[0];
  return {
    hybride: brandstof === "Hybride",
    carrosserie: hoofdletters(inrichting.toUpperCase(), 4),
    kleur: hoofdletters(kleur, 0),
    deuren: /^\d$/.test(deuren) ? deuren : "",
    vermogen_pk: vermogen ? String(Math.round(vermogen * 1.36)) : "",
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
    if (gegevens) {
      tekst = "Gegevens ingevuld vanuit de RDW. Controleer ze en pas ze zo nodig aan.";
      if (gegevens.hybride) tekst += " Bij een hybride: controleer het vermogen.";
    }
  } catch (fout) {
    console.warn(fout);
    tekst = "De RDW is nu niet bereikbaar. Vul de gegevens zelf in.";
  }
  // Intussen een ander kenteken ingevuld, of het formulier leeggemaakt: dit antwoord telt niet meer.
  if (bewerkt || schoon() !== kenteken) return;
  for (const naam of ["merk", "model", "bouwjaar", "brandstof", "carrosserie", "kleur", "deuren", "vermogen_pk"]) {
    const veld = autoFormulier.elements[naam];
    // Wat van een vorig kenteken kwam en niet is aangepast, mag niet blijven staan.
    if (gegevens?.[naam]) veld.value = gegevens[naam];
    else if (veld.value === uitRdw[naam]) veld.value = "";
  }
  uitRdw = gegevens ?? {};
  kentekenMelding.textContent = tekst;
  werkOpslaanBij();
}

// Alles wat Opslaan zou wegschrijven. De status hoort daar niet bij: die gaat direct.
const stand = () => JSON.stringify([
  [...autoFormulier.elements].filter((v) => v.name)
    .map((v) => (v.type === "checkbox" ? v.checked : v.value)),
  gekozenFotos.map((foto) => foto.id),
]);
const gewijzigd = () => !autoFormulier.hidden && stand() !== schoneStand;
const formulierBezig = () => autoFormulier.querySelector("fieldset").disabled;

// Bij aanpassen is Opslaan actief zodra er iets is gewijzigd. Een nieuwe auto kan als concept
// zodra er een kenteken is, en op de website zodra niets meer ontbreekt.
function werkOpslaanBij() {
  const waarde = (naam) => autoFormulier.elements[naam].value;
  const mist = bewerkt ? [] : ontbreekt({
    ...Object.fromEntries(VERPLICHT.map((naam) => [naam, waarde(naam)])),
    fotos: gekozenFotos,
  });
  opslaanKnop.disabled = bewerkt ? stand() === schoneStand : mist.length > 0;
  conceptKnop.disabled = !waarde("kenteken").trim();
  publiceerMist.hidden = !mist.length;
  publiceerMist.textContent = mist.length ? `Nog nodig voor publiceren: ${mist.join(", ")}.` : "";
}

// Een ontbrekend of ongeldig veld krijgt een rode rand en een tekst, zodat het niet alleen aan kleur hangt.
function toonVeldFout(veld, tekst) {
  const eerste = !autoFormulier.querySelector(".veld-fout");
  veld.classList.add("veld-fout");
  veld.setAttribute("aria-invalid", "true");
  let melding = document.getElementById(`fout-${veld.id}`);
  if (!melding) {
    melding = maak("p", { id: `fout-${veld.id}`, className: "veld-melding" });
    veld.after(melding);
  }
  melding.textContent = tekst;
  veld.setAttribute("aria-describedby", melding.id);
  if (eerste) veld.focus();
}
function wisVeldFout(veld) {
  veld.classList.remove("veld-fout");
  veld.removeAttribute("aria-invalid");
  veld.removeAttribute("aria-describedby");
  document.getElementById(`fout-${veld.id}`)?.remove();
}
const fotosFout = document.getElementById("fotos-fout");
function wisFouten() {
  autoFormulier.querySelectorAll(".veld-fout").forEach(wisVeldFout);
  fotosFout.hidden = true;
}
autoFormulier.addEventListener("invalid", (e) => {
  e.preventDefault();
  const veld = e.target;
  toonVeldFout(veld, veld.validity.valueMissing ? "Vul dit veld in." : (veld.title || "Deze waarde klopt niet."));
}, true);
autoFormulier.addEventListener("input", (e) => {
  if (e.target.classList?.contains("veld-fout")) wisVeldFout(e.target);
});

function legVast() {
  wisFouten();
  schoneStand = stand();
  werkOpslaanBij();
}

function meld(tekst) {
  melding.textContent = tekst;
}

function zetAdvertentieMenu(open) {
  menuPaneel.hidden = !open;
  menuPuntjes.setAttribute("aria-expanded", String(open));
}

function zetMenu(open) {
  gebruikerPaneel.hidden = !open;
  gebruikerKnop.setAttribute("aria-expanded", String(open));
}

// Zonder gebruiker het inlogformulier, met gebruiker het beheer.
function toon(gebruiker) {
  ingelogd = Boolean(gebruiker);
  formulier.hidden = ingelogd;
  gebruikersMenu.hidden = aanbod.hidden = !ingelogd;
  zetMenu(false);
  autoFormulier.hidden = true;
  if (!gebruiker) {
    statusBlad.close();
    wegBlad.close();
    verbergToast();
    bewerk(null);
    autos = [];
    aanbodLijst.replaceChildren();
    opslagMelding.textContent = aanbodMelding.textContent = "";
    wisHash();
  }
  document.getElementById("gebruiker").textContent = gebruiker?.email ?? "";
}

// Weergaven via de hash, zodat de terugknop van de telefoon werkt:
// geen hash = het aanbod, #nieuw = nieuwe advertentie, #auto=<id> = een bestaande.
function wisHash() {
  history.replaceState(null, "", location.pathname + location.search);
}

function toonWeergave() {
  if (!ingelogd) return;
  // Na verversen op het fotoscherm is de selectie weg: dan de advertentie zelf.
  if (location.hash.endsWith("/fotos")) history.replaceState(null, "", location.hash.slice(0, -"/fotos".length));
  zetFotoscherm(false);
  const auto = autos.find((a) => location.hash === `#auto=${encodeURIComponent(a.id)}`) ?? null;
  const opFormulier = location.hash === "#nieuw" || Boolean(auto);
  if (location.hash && !opFormulier) wisHash(); // onbekende of verwijderde auto
  autoFormulier.hidden = !opFormulier;
  aanbod.hidden = opFormulier;
  if (!opFormulier) return;
  opslagMelding.textContent = aanbodMelding.textContent = "";
  openHash = location.hash;
  bewerk(auto);
  window.scrollTo({ top: 0, behavior: "instant" });
}

// Terug via de geschiedenis als dat kan, zodat er geen dubbele stap in blijft staan.
function naarAanbod() {
  if (vanAanbod) {
    vanAanbod = false;
    history.back();
  } else {
    wisHash();
    toonWeergave();
  }
}

// Concepten kunnen zonder merk en model zijn.
const naamVan = (auto) => [auto.merk, auto.model].filter(Boolean).join(" ") || "Nog geen merk en model";

// Alleen voor wat bezoekers zien zijn de gegevens verplicht.
const isPubliek = (auto) => !["concept", "gearchiveerd"].includes(auto?.status);
const VERPLICHT = ["kenteken", "merk", "model", "bouwjaar", "kilometerstand", "prijs", "transmissie"];

// Statusbalk, menu en verplichte velden volgen de opgeslagen status.
function toonStatus() {
  const auto = bewerkt;
  document.getElementById("statusbalk").hidden = advertentieMenu.hidden = !auto;
  // Een nieuwe auto mag als concept onvolledig zijn; Publiceren controleert het zelf.
  for (const naam of VERPLICHT) autoFormulier.elements[naam].required = Boolean(auto) && isPubliek(auto);
  if (!auto) return;
  document.getElementById("statusbalk").className = `statusbalk status-${auto.status}`;
  document.getElementById("statusbalk-naam").textContent = STATUSSEN[auto.status];
  archiveerKnop.hidden = auto.status === "gearchiveerd";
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
  const titel = naamVan(velden);
  const paden = [];
  let autoGemaakt = false;
  try {
    const urls = await upload(db, id, bestanden, paden);
    const fotos = urls.map((src, i) => ({ auto_id: id, src, alt: `${titel}, foto ${i + 1}`, volgorde: i }));
    opslagMelding.textContent = "Auto opslaan…";
    autoGemaakt = true; // ook opruimen als alleen het antwoord verloren gaat
    let { error } = await db.from("autos").insert({ id, ...velden });
    if (!error && fotos.length) ({ error } = await db.from("fotos").insert(fotos));
    if (error) throw error;
  } catch (fout) {
    // Foto-rijen verdwijnen mee met de auto (on delete cascade).
    if (autoGemaakt) await db.from("autos").delete().eq("id", id);
    if (paden.length) await db.storage.from("autofotos").remove(paden);
    throw fout;
  }
  return id;
}

// `gekozen` zijn de foto's in de nieuwe volgorde. Weggehaalde foto's verdwijnen pas als laatste,
// zodat de auto bij een fout halverwege niet zonder foto's komt te staan.
async function werkBij(db, auto, velden, gekozen) {
  const titel = naamVan(velden);
  // Zelfgemaakte fotobeschrijvingen volgen de naam en volgorde; andere blijven staan.
  const oudeAlt = `${naamVan(auto)}, foto `;
  const alt = (foto, i) => (!foto.alt || foto.alt.startsWith(oudeAlt) ? `${titel}, foto ${i + 1}` : foto.alt);
  const paden = [];
  let deels = false;
  // Nieuwe foto's met hun plek in de volgorde.
  const nieuw = [...gekozen.entries()].filter(([, foto]) => foto.bestand);
  try {
    const urls = await upload(db, auto.id, nieuw.map(([, foto]) => foto.bestand), paden);
    opslagMelding.textContent = "Auto opslaan…";
    // single(): geeft een fout als de auto intussen ergens anders is verwijderd.
    let { error } = await db.from("autos").update(velden).eq("id", auto.id).select("id").single();
    if (error) throw error;
    deels = true;
    if (urls.length) {
      ({ error } = await db.from("fotos").insert(urls.map((src, i) => (
        { auto_id: auto.id, src, alt: `${titel}, foto ${nieuw[i][0] + 1}`, volgorde: nieuw[i][0] }
      ))));
      if (error) throw error;
      paden.length = 0; // nu in gebruik: niet meer opruimen
    }
    for (const [i, foto] of gekozen.entries()) {
      if (foto.bestand) continue;
      ({ error } = await db.from("fotos").update({ volgorde: i, alt: alt(foto, i) }).eq("id", foto.id));
      if (error) throw error;
    }
    const weg = auto.fotos.filter((f) => !gekozen.includes(f));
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

function knop(tekst, actie) {
  return maak("button", { type: "button", className: "btn btn-klein btn-donker", textContent: tekst, onclick: actie });
}

// De rij op de advertentie en het raster op het fotoscherm. Wijzigingen gaan pas in bij Opslaan.
function toonFotos() {
  const plaatje = (foto, i) => maak("img", { src: foto.src, alt: foto.alt || `Foto ${i + 1}`, draggable: false });
  const extra = gekozenFotos.length - 3;
  const tegel = maak("button", { type: "button", className: "foto-tegel", onclick: () => { location.hash = `${openHash}/fotos`; } },
    ...(extra > 0 ? [maak("strong", { textContent: `+${extra}` })] : []), "Alle foto's");
  fotoRij.replaceChildren(
    ...gekozenFotos.slice(0, 3).map((foto, i) => maak("li", {}, plaatje(foto, i))),
    maak("li", {}, tegel));
  fotoRaster.replaceChildren(...gekozenFotos.map((foto, i) => maak("li", {},
    plaatje(foto, i),
    ...(i ? [] : [maak("span", { className: "foto-hoofd", textContent: "Hoofdfoto" })]),
    maak("button", { type: "button", className: "foto-kruis", ariaLabel: `Foto ${i + 1} verwijderen`, onclick: () => verwijderFoto(foto) }, "×"))));
  werkOpslaanBij();
}

function verwijderFoto(foto) {
  if (!window.confirm("Weet je zeker dat je deze foto wil verwijderen?")) return;
  if (foto.bestand) URL.revokeObjectURL(foto.src);
  gekozenFotos = gekozenFotos.filter((f) => f !== foto);
  fotoMelding.textContent = "";
  toonFotos();
}

// Nieuwe foto's komen achteraan; wat boven het maximum komt, wordt niet toegevoegd.
function voegFotosToe(bestanden) {
  const passen = bestanden.slice(0, Math.max(0, MAX_FOTOS - gekozenFotos.length));
  const teveel = bestanden.length - passen.length;
  gekozenFotos.push(...passen.map((bestand) =>
    ({ id: crypto.randomUUID(), bestand, src: URL.createObjectURL(bestand), alt: bestand.name })));
  fotoMelding.textContent = teveel
    ? `Maximaal ${MAX_FOTOS} foto's per auto. ${teveel} ${teveel === 1 ? "foto is" : "foto's zijn"} niet toegevoegd.`
    : "";
  toonFotos();
}

function zetFotoscherm(open) {
  if (autoFormulier.classList.contains("toont-fotos") === open) return;
  autoFormulier.classList.toggle("toont-fotos", open);
  fotoMelding.textContent = "";
  window.scrollTo({ top: 0, behavior: "instant" });
}

// Zet het formulier op het aanpassen van een auto, of met null terug op toevoegen.
function bewerk(auto) {
  bewerkt = auto;
  autoFormulier.reset();
  uitRdw = {};
  kentekenMelding.textContent = "";
  const titel = auto ? naamVan(auto) : "Auto toevoegen";
  document.getElementById("formulier-titel").textContent = titel;
  opslaanKnop.textContent = auto ? "Opslaan" : "Publiceren";
  conceptKnop.hidden = Boolean(auto);
  autoFormulier.classList.toggle("is-nieuw", !auto);
  zetAdvertentieMenu(false);
  toonStatus();
  for (const foto of gekozenFotos) if (foto.bestand) URL.revokeObjectURL(foto.src);
  gekozenFotos = auto ? [...auto.fotos] : [];
  fotoMelding.textContent = "";
  toonFotos();
  for (const [naam, waarde] of Object.entries(auto ?? {})) {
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
  legVast();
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
  toonAanbod();
}

// Zelfde grens als de site (main.js): langer dan 2 weken verkocht staat er niet meer op.
function groepVan(auto) {
  if (auto.status === "concept") return "concept";
  if (auto.status === "gearchiveerd") return "archief";
  if (auto.status === "verkocht" && auto.verkocht_op) {
    const grens = new Date();
    grens.setDate(grens.getDate() - 14);
    if (auto.verkocht_op < grens.toLocaleDateString("sv-SE")) return "archief";
  }
  return "site";
}

// De hele kaart is één link; ontbrekende gegevens van een concept worden overgeslagen.
function kaart(auto) {
  const foto = auto.fotos[0];
  const info = maak("span", { className: "beheer-kaart-info" }, maak("strong", { textContent: naamVan(auto) }));
  const regel = (tekst, className = "") => info.append(maak("span", { textContent: tekst, className }));
  if (auto.kenteken) regel(auto.kenteken, "kentekenplaat");
  if (auto.prijs != null) regel(euro.format(auto.prijs));
  if (auto.kilometerstand != null) regel(`${getal.format(auto.kilometerstand)} km`);
  // Het statuslabel is een eigen knop naast de link: een knop in een link mag niet.
  const statusKnop = maak("button", { type: "button", className: "status-knop",
    ariaLabel: `Status wijzigen: ${STATUSSEN[auto.status]}` },
  maak("span", { className: `status-label status-${auto.status}` }, STATUSSEN[auto.status],
    maak("span", { className: "status-pijl", ariaHidden: "true" })));
  statusKnop.dataset.id = auto.id;
  return maak("li", {}, maak("a", {
    className: `beheer-kaart${auto.status === "concept" ? " is-concept" : ""}`,
    href: `#auto=${encodeURIComponent(auto.id)}`,
    draggable: false,
  },
  foto ? maak("img", { src: foto.src, alt: "", draggable: false })
    : maak("span", { className: "geen-foto", textContent: "Geen foto" }),
  info), statusKnop);
}

function toonAanbod() {
  const groepen = [["site", "Op de website"], ["concept", "Concept"], ["archief", "Archief"]];
  const archiefOpen = aanbodLijst.querySelector("details")?.open ?? false;
  aanbodLijst.replaceChildren(...groepen.flatMap(([groep, titel]) => {
    const inGroep = autos.filter((auto) => groepVan(auto) === groep);
    if (!inGroep.length) return [];
    const lijst = maak("ul", { className: "beheer-lijst" }, ...inGroep.map(kaart));
    // Het archief is ingeklapt.
    return groep === "archief"
      ? maak("details", { open: archiefOpen }, maak("summary", { textContent: `${titel} (${inGroep.length})` }), lijst)
      : maak("section", {}, maak("h3", { textContent: titel }), lijst);
  }));
}

// Wat er nog ontbreekt voordat een auto op de website mag.
function ontbreekt(auto) {
  const velden = ["kenteken", "prijs", "kilometerstand", "merk", "model", "bouwjaar", "transmissie"];
  const mist = velden.filter((veld) => !String(auto[veld] ?? "").trim());
  if (!auto.fotos.length) mist.push("foto");
  return mist;
}

// Onderblad met de statuskeuzes; `kies` krijgt de gekozen status (alleen als die anders is).
function openStatusBlad(auto, kies) {
  document.getElementById("status-titel").textContent = `Status van ${naamVan(auto)}`;
  // Alleen een concept of gearchiveerde auto moet eerst compleet zijn.
  const mist = ["concept", "gearchiveerd"].includes(auto.status) ? ontbreekt(auto) : [];
  const melding = document.getElementById("status-ontbreekt");
  melding.hidden = !mist.length;
  melding.textContent = mist.length
    ? `Nog niet compleet voor de website. Ontbreekt: ${mist.join(", ")}. Vul dit aan in de advertentie en tik eerst op Opslaan.`
    : "";
  document.getElementById("status-keuzes").replaceChildren(...STATUSKEUZES.map((keuze) => {
    const huidig = keuze.status === auto.status;
    return maak("button", {
      type: "button",
      className: "status-keuze",
      disabled: Boolean(keuze.publiek && mist.length),
      ariaCurrent: huidig ? "true" : null,
      onclick: () => {
        statusBlad.close();
        if (!huidig) kies(keuze.status);
      },
    },
    maak("span", { className: `status-stip status-${keuze.status}` }),
    maak("span", {}, maak("strong", { textContent: keuze.naam }), maak("small", { textContent: keuze.uitleg })),
    maak("span", { className: "status-vink", textContent: huidig ? "✓" : "" }));
  }));
  statusBlad.showModal();
}

let toastTimer;
function verbergToast() {
  clearTimeout(toastTimer);
  toast.hidden = true;
  delete toast.dataset.inactief;
}

// Met `ongedaan` erbij de knop "Ongedaan maken".
function toonToast(tekst, ongedaan) {
  verbergToast();
  toast.hidden = false;
  toastTekst.textContent = tekst;
  toastKnop.hidden = !ongedaan;
  toastKnop.textContent = "Ongedaan maken";
  toastKnop.onclick = ongedaan ?? null;
  toastTimer = setTimeout(verbergToast, 8000);
}

// De verkoopdatum hoort bij Verkocht en vervalt bij een andere publieke status.
// Archiveren laat hem staan.
function statusVelden(auto, status) {
  if (status === "gearchiveerd") return { status, verkocht_op: auto.verkocht_op };
  return { status, verkocht_op: status === "verkocht" ? new Date().toLocaleDateString("sv-SE") : null };
}

// Slaat status en verkoopdatum direct op. Het scherm verandert pas als de database het heeft.
// `terug` = dit is Ongedaan maken.
async function bewaarStatus(db, auto, velden, terug = false) {
  const vorige = { status: auto.status, verkocht_op: auto.verkocht_op };
  verbergToast();
  aanbodMelding.textContent = "";
  bezig(true);
  // single(): geeft een fout als er niets is gewijzigd.
  const { error } = await db.from("autos").update(velden).eq("id", auto.id).select("id").single();
  bezig(false);
  if (!ingelogd) return;
  if (error) {
    console.warn(error);
    toonToast(`Niet opgeslagen: ${naamVan(auto)} is nog ${STATUSSEN[auto.status].toLowerCase()}. Controleer de internetverbinding en probeer het opnieuw.`,
      terug ? () => bewaarStatus(db, auto, velden, true) : null);
    return;
  }
  Object.assign(auto, velden);
  toonAanbod();
  if (bewerkt === auto) toonStatus(); // alleen de balk: niet-opgeslagen velden blijven staan
  toonToast(`${naamVan(auto)}: ${STATUSSEN[auto.status].toLowerCase()}.`,
    terug ? null : () => bewaarStatus(db, auto, vorige, true));
}

// Tijdens opslaan of verwijderen niets anders laten starten.
function bezig(ja) {
  autoFormulier.querySelector("fieldset").disabled = ja;
  aanbod.inert = ja;
  uitlogKnop.disabled = ja; // uitloggen halverwege zou een halve auto achterlaten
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
    wisHash();
    registreer();
    toon(data.user);
    laadAanbod(db);
  });

  autoFormulier.kenteken.addEventListener("change", () => (rdw = vulIn()));
  // Enter in een veld mag een nieuwe auto niet ongemerkt publiceren.
  autoFormulier.addEventListener("keydown", (e) => {
    if (!bewerkt && e.key === "Enter" && e.target.matches("input:not([type=file], [type=checkbox])")) e.preventDefault();
  });

  const vraagWeg = (actie, uitleg = "Ga je nu terug, dan ben je ze kwijt.") => {
    naWeggooien = actie;
    document.getElementById("weg-uitleg").textContent = uitleg;
    wegBlad.showModal();
  };
  const verwerp = () => {
    legVast();
    naarAanbod();
  };
  // Weg van het formulier; met niet-opgeslagen wijzigingen eerst vragen.
  const verlaat = () => (gewijzigd() ? vraagWeg(verwerp) : naarAanbod());
  annuleerKnop.addEventListener("click", verlaat);
  document.getElementById("terug").addEventListener("click", verlaat);
  document.getElementById("weggooien").addEventListener("click", () => {
    wegBlad.close();
    naWeggooien();
  });
  // Sluiten, verversen of een andere pagina: de browser waarschuwt zelf.
  window.addEventListener("beforeunload", (e) => {
    if (!gewijzigd()) return;
    e.preventDefault();
    e.returnValue = "";
  });
  // Op id: het veld heeft geen `name`, zodat stand() en FormData het overslaan.
  autoFormulier.fotos.addEventListener("change", (e) => {
    voegFotosToe([...e.target.files]);
    e.target.value = ""; // hetzelfde bestand kan daarna opnieuw gekozen worden
  });
  document.getElementById("fotos-terug").addEventListener("click", () => history.back());
  // Slepen: met aanraking pas na ingedrukt houden, zodat gewoon vegen scrollt. Ook vanaf het
  // kruisje: dat beslaat op een smalle telefoon bijna het midden van de foto.
  if (window.Sortable) {
    Sortable.create(fotoRaster, {
      delay: 300,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      animation: 150,
      forceFallback: true, // zelfde gedrag op alle telefoons, met meescrollen
      fallbackTolerance: 5,
      scrollSensitivity: 90, // bovenaan ligt de vaste kop
      scrollSpeed: 14,
      forceAutoScrollFallback: true,
      onEnd: ({ oldIndex, newIndex }) => {
        gekozenFotos.splice(newIndex, 0, ...gekozenFotos.splice(oldIndex, 1));
        toonFotos();
      },
    });
  }
  autoFormulier.addEventListener("input", werkOpslaanBij);
  autoFormulier.addEventListener("change", werkOpslaanBij);

  const wijzigStatus = (auto, status) => bewaarStatus(db, auto, statusVelden(auto, status));
  document.getElementById("statusbalk").addEventListener("click", () => {
    const auto = bewerkt;
    openStatusBlad(auto, (status) => wijzigStatus(auto, status));
  });
  menuPuntjes.addEventListener("click", () => zetAdvertentieMenu(menuPaneel.hidden));
  archiveerKnop.addEventListener("click", () => {
    zetAdvertentieMenu(false);
    wijzigStatus(bewerkt, "gearchiveerd");
  });

  aanbodLijst.addEventListener("click", (e) => {
    const id = e.target.closest(".status-knop")?.dataset.id;
    const auto = autos.find((a) => a.id === id);
    if (auto) openStatusBlad(auto, (status) => wijzigStatus(auto, status));
  });
  // Tikken naast het blad sluit het.
  statusBlad.addEventListener("click", (e) => {
    if (e.target === statusBlad) statusBlad.close();
  });

  window.addEventListener("hashchange", () => {
    // Heen en weer tussen advertentie en fotoscherm: niets opnieuw laden.
    const advertentie = location.hash.replace(/\/fotos$/, "");
    if (!autoFormulier.hidden && advertentie === openHash) {
      zetFotoscherm(location.hash !== openHash);
    }
    // Terugknop of veeg terug met wijzigingen: eerst weer vooruit, dan vragen.
    if (!autoFormulier.hidden && !formulierBezig()) {
      if (advertentie === openHash) {
        if (teruggehouden && !wegBlad.open) vraagWeg(verwerp);
        teruggehouden = false;
        return;
      }
      if (gewijzigd()) {
        teruggehouden = true;
        statusBlad.close();
        history.forward();
        return;
      }
    }
    wegBlad.close();
    // Een open blad of Ongedaan maken hoort niet bij een ander scherm.
    statusBlad.close();
    verbergToast();
    // Binnen deze pagina gewisseld: de vorige stap in de geschiedenis is dan het aanbod.
    vanAanbod = Boolean(location.hash);
    toonWeergave();
  });

  verwijderKnop.addEventListener("click", async () => {
    zetAdvertentieMenu(false);
    const auto = bewerkt;
    const naam = naamVan(auto);
    if (!window.confirm(`${naam} en alle foto's definitief verwijderen?`)) return;
    bezig(true);
    opslagMelding.textContent = "Verwijderen…";
    let gelukt = true;
    try {
      await verwijder(db, auto);
    } catch (fout) {
      console.error(fout);
      gelukt = false;
    }
    await laadAanbod(db);
    bezig(false);
    // Na een fout blijft de advertentie open; anders terug naar het aanbod.
    if (!gelukt && bewerkt) bewerkt = autos.find((a) => a.id === bewerkt.id) ?? bewerkt;
    if (gelukt) {
      legVast();
      if (location.hash) naarAanbod();
      aanbodMelding.textContent = `${naam} is verwijderd.`;
    } else {
      (location.hash ? opslagMelding : aanbodMelding).textContent =
        "Verwijderen is niet gelukt. Controleer de internetverbinding en probeer het opnieuw.";
    }
  });

  autoFormulier.addEventListener("submit", async (e) => {
    e.preventDefault();
    const concept = e.submitter === conceptKnop;
    // Direct na het typen van het kenteken kan de RDW nog bezig zijn: die gegevens horen erbij.
    if (concept) {
      bezig(true);
      await rdw;
      bezig(false);
      if (autoFormulier.hidden) return;
    }
    const invoer = new FormData(autoFormulier);
    const tekst = (naam) => invoer.get(naam).trim();
    const getalOfLeeg = (naam) => (tekst(naam) ? Number(tekst(naam)) : null);
    const auto = bewerkt;
    const status = auto?.status ?? (concept ? "concept" : "beschikbaar");
    const publiek = isPubliek({ status });
    // Status en verkoopdatum staan hier bewust niet bij: Opslaan mag die niet terugzetten.
    const velden = {
      kenteken: tekst("kenteken").toUpperCase(),
      merk: tekst("merk") || null,
      model: tekst("model") || null,
      bouwjaar: getalOfLeeg("bouwjaar"),
      brandstof: tekst("brandstof"),
      kilometerstand: getalOfLeeg("kilometerstand"),
      transmissie: tekst("transmissie"),
      prijs: getalOfLeeg("prijs"),
      beschrijving: tekst("beschrijving"),
    };
    if (concept && !tekst("kenteken")) {
      opslagMelding.textContent = "Vul eerst een kenteken in.";
      return;
    }
    // `required` laat ook alleen spaties door.
    if (publiek && VERPLICHT.some((naam) => !tekst(naam))) {
      for (const naam of VERPLICHT) if (!tekst(naam)) toonVeldFout(autoFormulier.elements[naam], "Vul dit veld in.");
      opslagMelding.textContent = "Vul kenteken, merk, model, bouwjaar, kilometerstand, transmissie en prijs in.";
      return;
    }
    if (publiek && !gekozenFotos.length) {
      fotosFout.textContent = "Voeg minstens één foto toe.";
      fotosFout.hidden = false;
      opslagMelding.textContent = "Een auto heeft minstens één foto nodig.";
      return;
    }
    Object.assign(velden, {
      uitgelicht: invoer.has("uitgelicht"),
      uitvoering: tekst("uitvoering"),
      carrosserie: tekst("carrosserie"),
      kleur: tekst("kleur"),
      vermogen_pk: getalOfLeeg("vermogen_pk"),
      deuren: getalOfLeeg("deuren"),
      opties: tekst("opties").split("\n").map((o) => o.trim()).filter(Boolean),
    });
    if (!auto) velden.status = status;
    bezig(true);
    try {
      let id = auto?.id;
      if (auto) await werkBij(db, auto, velden, gekozenFotos);
      else id = await voegToe(db, velden, gekozenFotos.map((foto) => foto.bestand));
      await laadAanbod(db);
      opslagMelding.textContent = "";
      legVast();
      if (location.hash) {
        // De browser zet de oude scrollpositie terug; daarna de bevestiging in beeld brengen.
        window.addEventListener("hashchange", () => aanbodMelding.scrollIntoView({ block: "nearest" }), { once: true });
        naarAanbod();
      }
      const link = maak("a", { href: `auto.html?id=${encodeURIComponent(id)}`, textContent: "Bekijk op de site" });
      const naam = velden.merk || velden.model ? naamVan(velden) : velden.kenteken || naamVan(velden);
      const gedaan = auto ? "is opgeslagen" : publiek ? "staat op de site" : "is als concept opgeslagen";
      aanbodMelding.replaceChildren(`${naam} ${gedaan}. `, ...(publiek ? [link] : []));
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
      // Intussen met de terugknop naar het aanbod: de melding daar tonen.
      if (!location.hash) aanbodMelding.textContent = opslagMelding.textContent;
    }
    bezig(false);
  });

  gebruikerKnop.addEventListener("click", () => zetMenu(gebruikerPaneel.hidden));
  // pointerdown: iOS geeft een klik op een leeg stuk pagina niet door aan het document.
  document.addEventListener("pointerdown", (e) => {
    if (!gebruikersMenu.contains(e.target)) zetMenu(false);
    if (!advertentieMenu.contains(e.target)) zetAdvertentieMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    zetMenu(false);
    zetAdvertentieMenu(false);
  });

  const uitloggen = async () => {
    meld("");
    // 'local': alleen dit apparaat uitloggen.
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) meld("Uitloggen is niet gelukt. Probeer het opnieuw.");
  };
  uitlogKnop.addEventListener("click", () => {
    zetMenu(false);
    if (gewijzigd()) vraagWeg(uitloggen, "Log je nu uit, dan ben je ze kwijt.");
    else uitloggen();
  });

  // Uitloggen na een uur zonder activiteit. Het tijdstip van de laatste activiteit staat in
  // localStorage, zodat tabbladen het delen en een slapende telefoon het bij terugkomst nog weet.
  let uitloggenBezig = false;
  let laatstGeschreven = 0;
  const laatsteActiviteit = () => {
    try { return Number(localStorage.getItem(ACTIVITEIT_SLEUTEL)) || 0; } catch { return 0; }
  };
  const registreer = () => {
    laatstGeschreven = Date.now();
    try { localStorage.setItem(ACTIVITEIT_SLEUTEL, String(laatstGeschreven)); } catch { /* geen opslag: dan telt alleen dit tabblad */ }
  };
  const verlopen = () => Date.now() - laatsteActiviteit() >= INACTIEF_MS;
  const uitloggenInactief = async () => {
    if (uitloggenBezig) return;
    // Midden in opslaan niet afbreken: de volgende controle probeert het opnieuw.
    if (formulierBezig() || aanbod.inert) return;
    uitloggenBezig = true;
    const verloren = gewijzigd();
    await uitloggen();
    uitloggenBezig = false;
    if (!ingelogd) meld(verloren ? `${UITGELOGD_TEKST}. Niet-opgeslagen wijzigingen zijn verloren.` : UITGELOGD_TEKST);
  };
  const controleerInactief = () => {
    if (!ingelogd) return;
    const over = INACTIEF_MS - (Date.now() - laatsteActiviteit());
    if (over <= 0) uitloggenInactief();
    else if (over <= WAARSCHUWING_MS && gewijzigd() && toast.dataset.inactief !== "ja") {
      toonToast("Je wordt over enkele minuten uitgelogd. Niet-opgeslagen wijzigingen gaan dan verloren.", () => {
        registreer();
        verbergToast();
      });
      toastKnop.textContent = "Ik ben er nog";
      clearTimeout(toastTimer); // blijft staan tot er iets gebeurt
      toast.dataset.inactief = "ja";
    }
  };
  const bijActiviteit = (e) => {
    if (!ingelogd) return;
    if (verlopen()) { controleerInactief(); return; }
    // Het aantikken van "Ik ben er nog" regelt de knop zelf.
    if (toast.dataset.inactief === "ja" && !toast.contains(e.target)) verbergToast();
    if (Date.now() - laatstGeschreven > 1000) registreer();
  };
  for (const naam of ["pointerdown", "keydown", "scroll", "wheel", "touchstart", "input"]) {
    document.addEventListener(naam, bijActiviteit, { capture: true, passive: true });
  }
  setInterval(controleerInactief, 10000);
  document.addEventListener("visibilitychange", controleerInactief);
  window.addEventListener("pageshow", controleerInactief);

  // Ook als de sessie verloopt of in een ander tabblad wordt uitgelogd.
  db.auth.onAuthStateChange((gebeurtenis) => {
    if (gebeurtenis !== "SIGNED_OUT") return;
    toon(null);
    if (!uitloggenBezig && verlopen()) meld(UITGELOGD_TEKST);
  });

  // getUser vraagt de server of de opgeslagen sessie echt is; zonder sessie is er geen verzoek.
  const { data } = await db.auth.getUser();
  meld("");
  toon(data.user);
  if (!data.user) return;
  // Sessie van voor deze controle: de teller begint nu.
  if (!laatsteActiviteit()) registreer();
  if (verlopen()) {
    await uitloggenInactief();
    return;
  }
  await laadAanbod(db);
  toonWeergave(); // na verversen op een advertentie
}

start();
