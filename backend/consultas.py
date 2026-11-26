"""Consultas ao SISMOURA: dados do fornecedor e itens das notas de entrada (compras)."""
from datetime import date, datetime

from .banco import consultar


def _num(v):
    return 0.0 if v is None else float(v)


def _data(v):
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, date):
        return v.isoformat()
    return str(v)[:10] if v else ""


def fornecedor(codigo):
    """Nome do fornecedor no cadastro (Pessoa). None se o código não existir."""
    linhas = consultar(
        "SELECT TOP 1 Codigo, Nome, Nome_Fantasia, Inativo FROM Pessoa WHERE Codigo = ?", (codigo,))
    if not linhas:
        return None
    p = linhas[0]
    return {
        "codigo": int(p["Codigo"]),
        "nome": (p["Nome"] or "").strip(),
        "fantasia": (p["Nome_Fantasia"] or "").strip(),
        "inativo": (p["Inativo"] or "N").upper() == "S",
    }


def compras(codigo):
    """Todos os itens das notas de entrada do fornecedor (histórico de compras).

    Volume pequeno (alguns milhares de itens por fornecedor), então vem tudo de uma vez
    e o navegador filtra por mês, busca e monta a lista de produtos.
    """
    linhas = consultar(
        """
        SELECT e.Chave, e.Data_Entrada, e.Data_Emissao, e.Nota_Fiscal,
               i.Codigo AS Item, i.Codigo_Produto, p.Nome, p.Unidade,
               i.Quantidade, i.Valor_Unitario, i.Valor_Total
        FROM Entrada_Produto e
        JOIN Entrada_Produto_Itens i ON i.Chave = e.Chave
        LEFT JOIN Produto p ON p.Codigo = i.Codigo_Produto
        WHERE e.Codigo_Fornecedor = ?
          AND e.Data_Entrada IS NOT NULL
          AND i.Codigo_Produto IS NOT NULL
        ORDER BY e.Data_Entrada DESC, e.Chave DESC, i.Codigo
        """,
        (codigo,),
        timeout=60,
    )
    return [
        {
            "id": f"{l['Chave']}-{l['Item']}",
            "nota": (l["Nota_Fiscal"] or "").lstrip("0") or "—",
            "data": _data(l["Data_Entrada"]),
            "codigo": str(l["Codigo_Produto"]),
            "descricao": (l["Nome"] or f"PRODUTO {l['Codigo_Produto']}").strip(),
            "unidade": (l["Unidade"] or "").strip().upper(),
            "quantidade": round(_num(l["Quantidade"]), 3),
            "valorUnitario": round(_num(l["Valor_Unitario"]), 4),
            "valorTotal": round(_num(l["Valor_Total"]), 2),
        }
        for l in linhas
    ]
