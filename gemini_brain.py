import os
import sys
import argparse
from pathlib import Path
import google.generativeai as genai

# --- CONFIGURAZIONE DINAMICA (SOGGETTA AD AUTO-SANITIZZAZIONE) ---
API_KEY = "INSERISCI_LA_TUA_API_KEY_QUI"
VAULT_PATH = "./"
RAW_DIR = "00_RAW"
WIKI_DIR = "01_WIKI"

SYSTEM_PROMPT = """
Agisci come un Architetto della Conoscenza. Il tuo compito è trasformare file
grezzi in una struttura wiki atomica.
Per ogni input:
1. Genera note sintetiche e ben strutturate in formato Markdown (.md).
2. Usa collegamenti bi-direzionali tipo [[Nome Nota]].
3. Estrai entità, concetti filosofici, scientifici o tecnici e crea schede di
   sintesi.
4. Ogni nota deve contenere un frontmatter YAML iniziale con tag e data.
Restituisci l'output direttamente in formato Markdown pronto per la scrittura.
"""


def init_gemini():
    """Inizializza il client SDK per Google Gemini."""
    if not API_KEY or API_KEY == "INSERISCI_LA_TUA_API_KEY_QUI":
        print("[-] Errore: API Key non configurata o non valida.")
        sys.exit(1)
    genai.configure(api_key=API_KEY)
    return genai.GenerativeModel('gemini-1.5-pro')


def process_file(file_path: Path, user_prompt: str, model) -> str:
    """Gestisce sia file di testo che file multimediali (immagini/audio)
    inviandoli a Gemini."""
    ext = file_path.suffix.lower()
    content_payload = []

    # Gestione file multimediali (OCR / Analisi visiva o audio)
    if ext in ['.png', '.jpg', '.jpeg', '.webp', '.mp3', '.wav']:
        print(f"[*] Caricamento file multimediale tramite API: {file_path.name}...")
        uploaded_file = genai.upload_file(path=str(file_path))
        content_payload.append(uploaded_file)
    else:
        # File di testo standard
        text_content = file_path.read_text(encoding='utf-8', errors='ignore')
        content_payload.append(f"CONTENUTO DEL FILE ({file_path.name}):\n{text_content}")

    # Costruzione delle istruzioni combinate
    full_instruction = f"{SYSTEM_PROMPT}\n\nISTRUZIONE DINAMICA DELL'UTENTE:\n{user_prompt}"
    content_payload.insert(0, full_instruction)

    print(f"[*] Invio dati a Gemini per {file_path.name}...")
    response = model.generate_content(content_payload)
    return response.text


def run_brain(dynamic_instruction: str = ""):
    """Esegue il ciclo di scansione della cartella 00_RAW e genera gli output
    in 01_WIKI."""
    model = init_gemini()
    base_path = Path(VAULT_PATH)
    raw_path = base_path / RAW_DIR
    wiki_path = base_path / WIKI_DIR
    raw_path.mkdir(parents=True, exist_ok=True)
    wiki_path.mkdir(parents=True, exist_ok=True)

    files = [f for f in raw_path.iterdir() if f.is_file() and not f.name.startswith('.')]
    if not files:
        print(f"[-] Nessun file trovato nella cartella RAW ({RAW_DIR}).")
        return

    instruction_text = dynamic_instruction if dynamic_instruction else "Elabora i file secondo le direttive generali."

    for file in files:
        try:
            print(f"[*] Inizio elaborazione: {file.name}")
            markdown_output = process_file(file, instruction_text, model)

            # Salvataggio della nota elaborata in 01_WIKI
            output_filename = f"Sintesi_{file.stem}.md"
            output_file = wiki_path / output_filename
            output_file.write_text(markdown_output, encoding='utf-8')
            print(f"[+] Nota generata con successo: {output_file.name}")
        except Exception as e:
            print(f"[-] Errore durante l'elaborazione di {file.name}: {e}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Second Brain Gemini Ingestion Engine")
    parser.add_argument("--prompt", type=str, default="", help="Istruzione testuale dinamica iniettata da chat/prompt")
    args = parser.parse_args()
    run_brain(dynamic_instruction=args.prompt)
