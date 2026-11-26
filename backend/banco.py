"""Acesso somente leitura ao SQL Server (SISMOURA) da unidade configurada no .env."""
import logging

import mssql_python

from .config import BANCO

log = logging.getLogger("avarias")

# READ UNCOMMITTED: não trava o PDV. NOCOUNT: evita resultados vazios antes do SELECT.
_PREFIXO = "SET NOCOUNT ON; SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;\n"


class ErroBanco(Exception):
    """Erro com mensagem segura para o navegador (sem servidor, banco, usuário ou senha)."""


def _string_conexao():
    esc = lambda v: "{" + str(v).replace("}", "}}") + "}"
    return (f"Server={BANCO['servidor']};Database={BANCO['banco']};"
            f"UID={esc(BANCO['usuario'])};PWD={esc(BANCO['senha'])};"
            "Encrypt=yes;TrustServerCertificate=yes")


def _motivo(exc):
    """Resume o erro do driver sem expor detalhes da infraestrutura."""
    t = str(exc).lower()
    if "login failed" in t or "18456" in t:
        return "usuário ou senha do banco recusados (confira o .env)"
    if "timeout" in t or "timed out" in t:
        return "o banco demorou demais para responder"
    if any(x in t for x in ("network", "server was not found", "could not open", "tcp provider", "named pipes", "08001")):
        return "o servidor do banco não respondeu (fora da rede ou desligado)"
    if "invalid object" in t or "invalid column" in t:
        return "a estrutura do banco é diferente da esperada"
    return "erro ao consultar o banco"


def consultar(sql, params=(), timeout=30):
    """Executa um SELECT e devolve a lista de linhas como dicionários."""
    if not sql.lstrip().upper().startswith(("SELECT", "WITH")):
        raise ValueError("Somente consultas de leitura.")
    try:
        conn = mssql_python.connect(_string_conexao(), timeout=timeout, autocommit=False)
    except Exception as e:  # noqa: BLE001
        log.error("Conexão falhou: %s", e)
        raise ErroBanco(_motivo(e)) from None
    try:
        conn.timeout = timeout
        cur = conn.cursor()
        cur.execute(_PREFIXO + sql, *params)
        while cur.description is None and cur.nextset():
            pass
        colunas = [c[0] for c in cur.description]
        return [dict(zip(colunas, linha)) for linha in cur.fetchall()]
    except Exception as e:  # noqa: BLE001
        log.error("Consulta falhou: %s", e)
        raise ErroBanco(_motivo(e)) from None
    finally:
        try:
            conn.rollback()
        finally:
            conn.close()
