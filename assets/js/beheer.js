/* Beheerportaal: inloggen en uitloggen met Supabase Auth, en auto's toevoegen.
   Het verbergen van schermen is geen beveiliging; die zit in de toegangsregels (RLS) van de database. */

const melding = document.getElementById("melding");
const formulier = document.getElementById("inlog-formulier");
const beheer = document.getElementById("beheer");
const autoFormulier = document.getElementById("auto-formulier");
const opslagMelding = document.getElementById("opslag-melding");

// Langste zijde en JPEG-kwaliteit van een foto na verkleinen.
const FOTO_MAX = 1600;
const FOTO_KWALITEIT = 0.82;

function meld(tekst) {
  melding.textContent = tekst;
}

// Zonder gebruiker het inlogformulier, met gebruiker het beheer.
function toon(gebruiker) {
  formulier.hidden = Boolean(gebruiker);
  beheer.hidden = !gebruiker;
  autoFormulier.hidden = !gebruiker;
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

// Eerst de foto's, dan pas de auto: zo staat hij niet zonder foto's op de site.
// Mislukt er iets, dan wordt alles van deze poging weer weggehaald.
async function voegToe(db, velden, bestanden) {
  const id = crypto.randomUUID();
  const titel = `${velden.merk} ${velden.model}`;
  const paden = [];
  const fotos = [];
  let autoGemaakt = false;
  try {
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
      const pad = `${id}/${i + 1}.jpg`;
      paden.push(pad);
      const { error } = await db.storage.from("autofotos").upload(pad, klein, { contentType: "image/jpeg" });
      if (error) throw error;
      const { data } = db.storage.from("autofotos").getPublicUrl(pad);
      fotos.push({ auto_id: id, src: data.publicUrl, alt: `${titel}, foto ${i + 1}`, volgorde: i });
    }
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
      kilometerstand: Number(tekst("kilometerstand")),
      transmissie: tekst("transmissie"),
      prijs: Number(tekst("prijs")),
      beschrijving: tekst("beschrijving"),
    };
    if (!velden.merk || !velden.model) {
      opslagMelding.textContent = "Vul merk en model in.";
      return;
    }
    const vak = autoFormulier.querySelector("fieldset");
    const bestanden = [...autoFormulier.fotos.files];
    vak.disabled = true;
    try {
      const id = await voegToe(db, velden, bestanden);
      autoFormulier.reset();
      const link = document.createElement("a");
      link.href = `auto.html?id=${encodeURIComponent(id)}`;
      link.textContent = "Bekijk op de site";
      opslagMelding.replaceChildren(`${velden.merk} ${velden.model} staat op de site. `, link);
    } catch (fout) {
      console.error(fout);
      opslagMelding.textContent = fout.uitleg
        ?? "Opslaan is niet gelukt. Controleer de internetverbinding en probeer het opnieuw.";
    }
    vak.disabled = false;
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
}

start();
