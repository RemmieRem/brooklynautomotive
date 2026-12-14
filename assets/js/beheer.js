/* Beheerportaal: inloggen en uitloggen met Supabase Auth.
   Het verbergen van schermen is geen beveiliging; die zit in de toegangsregels (RLS) van de database. */

const melding = document.getElementById("melding");
const formulier = document.getElementById("inlog-formulier");
const beheer = document.getElementById("beheer");

function meld(tekst) {
  melding.textContent = tekst;
}

// Zonder gebruiker het inlogformulier, met gebruiker het beheer.
function toon(gebruiker) {
  formulier.hidden = Boolean(gebruiker);
  beheer.hidden = !gebruiker;
  document.getElementById("gebruiker").textContent = gebruiker?.email ?? "";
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
