"""Configuração lida do .env (porta, unidade e login do banco SISMOURA).

Nada daqui vai para o navegador, a não ser o nome da unidade.
"""
import os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def _ler_env():
    """Carrega o .env da pasta do projeto (sem sobrescrever variáveis já definidas no ambiente)."""
    arq = RAIZ / ".env"
    if not arq.exists():
        return
    for linha in arq.read_text(encoding="utf-8-sig").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        nome, valor = linha.split("=", 1)
        os.environ.setdefault(nome.strip(), valor.strip().strip('"').strip("'"))


_ler_env()

PORTA = int(os.getenv("PORT", "3015"))
CACHE_MINUTOS = float(os.getenv("CACHE_MINUTOS", "10"))
LOJA_NOME = os.getenv("LOJA_NOME", "Parque Dez")

BANCO = {
    "servidor": os.getenv("DB_SERVIDOR", ""),
    "banco": os.getenv("DB_BANCO", ""),
    "usuario": os.getenv("DB_USUARIO", ""),
    "senha": os.getenv("DB_SENHA", ""),
}

CONFIGURADO = all(BANCO.values())
