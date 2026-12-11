import { Profile } from './types'

function orPlaceholder(value: string, fallback: string): string {
  const clean = (value ?? '').trim()
  return clean || fallback
}

/**
 * Prompt for the user's own AI chatbot to write a master letter body.
 * The prompt itself is German because the resulting letter must be German.
 */
export function buildMasterPrompt(profile: Profile): string {
  const name = orPlaceholder(profile.fullName, '[mein vollständiger Name]')
  const street = orPlaceholder(profile.street, '[meine Straße und Hausnummer]')
  const plzCity = orPlaceholder(profile.plzCity, '[meine PLZ und mein Ort]')
  const phone = orPlaceholder(profile.phone, '[meine Telefonnummer]')
  const email = orPlaceholder(profile.email, '[meine E-Mail-Adresse]')
  const ort = orPlaceholder(profile.ort, '[mein Ort]')
  const targetJob = orPlaceholder(profile.targetJob, '[mein Wunsch-Ausbildungsberuf]')

  return `Du bist eine erfahrene Person, die Bewerbungen für Ausbildungsplätze in Deutschland schreibt. Hilf mir, ein persönliches Anschreiben zu verfassen.

Meine Angaben:
- Name: ${name}
- Adresse: ${street}, ${plzCity}
- Telefon: ${phone}
- E-Mail: ${email}
- Ort: ${ort}
- Wunsch-Ausbildungsberuf: ${targetJob}

Aufgabe:
Schreibe den Textkörper eines Anschreibens für eine Bewerbung um einen Ausbildungsplatz als {{AUSBILDUNGSBERUF}}.

Wichtige Regeln:
- Schreibe auf natürlichem, persönlichem und glaubwürdigem Deutsch. Kein generischer KI-Stil, keine Floskeln, keine aufgeblähten Formulierungen.
- Länge: 150–250 Wörter.
- Höflich und formell, aber menschlich. Erfinde keine Fakten über mich.
- Der Text ist NUR der Briefkörper: kein Absenderblock, kein Empfängerblock, kein Datum, keine Betreffzeile.
- Beginne mit der Anrede {{ANSPRECHPARTNER_ANREDE}} und beende den Text mit „Mit freundlichen Grüßen“.
- Verwende exakt diese Platzhalter und ändere sie nicht: {{FIRMA}}, {{ANSPRECHPARTNER_ANREDE}}, {{AUSBILDUNGSBERUF}}, {{BEGINN}}, {{PERSOENLICHER_SATZ}}.
- {{PERSOENLICHER_SATZ}} ist genau ein konkreter, echter Satz, der erklärt, warum ich zu genau diesem Unternehmen möchte.
- Wenn du mehr Informationen über mich brauchst, stelle mir zuerst bis zu 5 kurze Fragen. Sonst schreibe direkt.

Ausgabe:
Gib am Ende NUR den Brieftext als reinen Text zurück – kein Markdown, keine Erklärungen, keine Anführungszeichen und keine Kommentare.`
}

export interface ResearchBatchInfo {
  index: number
  total: number
}

/**
 * Prompt for researching one or more companies. Output is a forgiving tagged block.
 */
export function buildResearchPrompt(
  inputLines: string[],
  targetJob = '',
  batch?: ResearchBatchInfo,
): string {
  const cleaned = inputLines.map((line) => line.trim()).filter(Boolean)
  const list = cleaned.length > 0 ? cleaned.map((line) => `- ${line}`).join('\n') : '- [Unternehmen]'
  const job = targetJob.trim()
  const batchInstruction =
    batch && batch.total > 1
      ? `Das ist Stapel ${batch.index} von ${batch.total}. Der Stapel enthält genau ${cleaned.length} Unternehmen. Recherchiere ausschließlich diese Unternehmen. Gib genau ${cleaned.length} Blöcke aus und füge keine weiteren Unternehmen hinzu.`
      : ''

  const jobInstruction = job
    ? `Gesuchte Ausbildung: ${job}
Wichtig: Prüfe für jedes Unternehmen gezielt, ob genau diese Ausbildung (${job}) aktuell angeboten bzw. ausgeschrieben wird. Suche nicht nach irgendeiner Ausbildung des Unternehmens, sondern nach dieser konkreten Position. Wenn in einer Unternehmenszeile ein abweichender Beruf genannt ist, gilt der Beruf aus dieser Zeile.`
    : `Gesuchte Ausbildung: die in der jeweiligen Unternehmenszeile genannte Ausbildung. Wenn dort keine genannt ist, prüfe die Ausbildung, die das Unternehmen aktuell anbietet, und schreibe den konkreten Beruf in AUSBILDUNGSBERUF.`

  return `Recherchiere für mich die folgenden Unternehmen bzw. Ausbildungsbetriebe für eine Bewerbung um einen Ausbildungsplatz in Deutschland. Nutze die Websuche und prüfe, ob dort aktuell die genannte Ausbildung angeboten wird.

Unternehmen (eine Zeile pro Betrieb, ggf. mit Ort und Ausbildungsberuf):
${list}

${batchInstruction}
${jobInstruction}

Regeln:
- Erfinde NIEMALS Daten. Wenn du etwas nicht sicher bestätigen kannst, schreibe UNBEKANNT.
- Gib für jedes Unternehmen eine Quell-URL an, die deine Angaben belegt.
- Wenn keine konkrete Ansprechperson bestätigt ist, setze ANSPRECHPARTNER: UNBEKANNT und ANREDE: Sehr geehrte Damen und Herren.
- Verwende „Sehr geehrte Frau [Nachname]“ bzw. „Sehr geehrter Herr [Nachname]“ nur, wenn die Person bestätigt ist.
- PERSOENLICHER_SATZ: genau ein echter, konkreter Satz, warum ich zu genau diesem Unternehmen möchte. Keine Floskeln.
- AUSBILDUNG_VERFUEGBAR: JA, NEIN oder UNKLAR. Setze NEIN nur, wenn die konkrete Ausbildung nachweislich nicht angeboten wird.
- BEWERBUNGSFRIST: Datum oder UNBEKANNT.
- Wenn eine Angabe nicht auffindbar ist, schreibe UNBEKANNT.

Ausgabeformat:
Gib für jedes Unternehmen genau einen Block aus, exakt in diesem Format:

===BEWERBUNG===
FIRMA: ...
STRASSE: ...
PLZ_ORT: ...
ANSPRECHPARTNER: ... (oder UNBEKANNT)
ANREDE: Sehr geehrte Frau X / Sehr geehrter Herr X / Sehr geehrte Damen und Herren
AUSBILDUNGSBERUF: ...
BEGINN: ...
BEWERBUNGSFRIST: ...
AUSBILDUNG_VERFUEGBAR: JA / NEIN / UNKLAR
PERSOENLICHER_SATZ: ...
QUELLE: https://...
===ENDE===

Gib keine weiteren Erklärungen aus, außer den Blöcken. Wenn du eine Angabe nicht findest: UNBEKANNT.`
}
