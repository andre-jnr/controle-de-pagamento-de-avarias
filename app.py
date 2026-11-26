"""Controle de pagamento de avarias (hortifruti): saldo de avaria por fornecedor.

Produtos e histórico de compras vêm ao vivo do SISMOURA da unidade do .env (somente leitura).
Avarias e abatimentos são lançados na página.

  python app.py             -> modo local: só este computador (http://localhost:PORTA)
  python app.py --producao  -> servidor da empresa: Waitress, aceita acesso da rede
  python app.py --testar    -> testa a conexão com o banco (diagnóstico)
"""
import json
import logging
import socket
import sys
import threading
import time

from flask import Flask, Response, request, send_from_directory

from backend import consultas
from backend.banco import ErroBanco
from backend.config import CACHE_MINUTOS, CONFIGURADO, LOJA_NOME, PORTA, RAIZ

PORTA_OCUPADA = 3
WEB = RAIZ / "web"

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(message)s", datefmt="%Y-%m-%d %H:%M:%S")
log = logging.getLogger("avarias")

app = Flask(__name__, static_folder=None)


# ------------------------------------------------------------------
# Cache simples por chave (evita consultar o banco a cada clique)
# ------------------------------------------------------------------
_cache = {}
_travas = {}
_trava_global = threading.Lock()


def _em_cache(chave, gerar, atualizar=False):
    with _trava_global:
        trava = _travas.setdefault(chave, threading.Lock())
    with trava:
        item = _cache.get(chave)
        if not atualizar and item and time.time() - item["quando"] < CACHE_MINUTOS * 60:
            return item["dados"], item["quando"]
        dados = gerar()
        _cache[chave] = {"dados": dados, "quando": time.time()}
        return dados, _cache[chave]["quando"]


def _json(obj, status=200):
    return Response(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), status=status,
                    mimetype="application/json")


def _codigo(valor):
    try:
        cod = int(valor)
    except (TypeError, ValueError):
        return None
    return cod if 0 < cod < 10**12 else None


# ------------------------------------------------------------------
# Rotas
# ------------------------------------------------------------------
@app.get("/")
def index():
    return send_from_directory(WEB, "index.html")


@app.get("/<path:arquivo>")
def estaticos(arquivo):
    # só serve o que está dentro de web/ (o .env e o código Python ficam fora)
    return send_from_directory(WEB, arquivo)


@app.get("/api/status")
def status():
    return _json({"loja": LOJA_NOME, "configurado": CONFIGURADO})


@app.get("/api/fornecedor/<cod>")
def api_fornecedor(cod):
    codigo = _codigo(cod)
    if codigo is None:
        return _json({"erro": "Código de fornecedor inválido."}, 400)
    try:
        dados, _ = _em_cache(("forn", codigo), lambda: consultas.fornecedor(codigo))
    except ErroBanco as e:
        return _json({"erro": f"Não foi possível consultar o SISMOURA: {e}"}, 502)
    if not dados:
        return _json({"erro": f"Fornecedor {codigo} não encontrado no SISMOURA ({LOJA_NOME})."}, 404)
    return _json(dados)


@app.get("/api/fornecedor/<cod>/compras")
def api_compras(cod):
    codigo = _codigo(cod)
    if codigo is None:
        return _json({"erro": "Código de fornecedor inválido."}, 400)
    atualizar = request.args.get("atualizar") == "1"
    try:
        itens, quando = _em_cache(("compras", codigo), lambda: consultas.compras(codigo), atualizar)
    except ErroBanco as e:
        return _json({"erro": f"Não foi possível consultar o SISMOURA: {e}"}, 502)
    return _json({"loja": LOJA_NOME, "fornecedor": codigo, "atualizadoEm": int(quando * 1000), "itens": itens})


@app.errorhandler(404)
def nao_encontrado(_):
    if request.path.startswith("/api/"):
        return _json({"erro": "Rota não encontrada."}, 404)
    return Response("Página não encontrada.", 404)


# ------------------------------------------------------------------
# Inicialização
# ------------------------------------------------------------------
def _porta_livre(porta):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", porta)) != 0


def _testar():
    print(f"Unidade: {LOJA_NOME}")
    if not CONFIGURADO:
        print("O .env está incompleto (DB_SERVIDOR, DB_BANCO, DB_USUARIO, DB_SENHA).")
        return 1
    try:
        from backend.banco import consultar
        consultar("SELECT TOP 1 Codigo FROM Pessoa")
        print("Conexão com o banco: OK")
        return 0
    except ErroBanco as e:
        print(f"Conexão com o banco: FALHOU ({e})")
        return 1


def main():
    args = sys.argv[1:]
    if "--testar" in args:
        sys.exit(_testar())

    if not CONFIGURADO:
        log.warning("O .env está incompleto: produtos e compras não vão carregar. Veja o .env.example.")

    if not _porta_livre(PORTA):
        log.error("A porta %s já está em uso. Feche o outro programa ou ajuste PORT no .env.", PORTA)
        sys.exit(PORTA_OCUPADA)

    if "--producao" in args:
        from waitress import serve
        log.info("Controle de avarias (%s) em http://0.0.0.0:%s", LOJA_NOME, PORTA)
        serve(app, host="0.0.0.0", port=PORTA, threads=8)
    else:
        log.info("Controle de avarias (%s) em http://localhost:%s", LOJA_NOME, PORTA)
        app.run(host="127.0.0.1", port=PORTA, debug=False)


if __name__ == "__main__":
    main()
