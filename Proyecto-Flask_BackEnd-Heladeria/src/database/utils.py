"""Funciones de apoyo que usan todos los blueprints."""
from datetime import date, datetime, timedelta
from decimal import Decimal


def limpiar(valor):
    """Convierte los tipos de MySQL a valores que Angular entiende en JSON."""
    if isinstance(valor, Decimal):
        return float(valor)
    if isinstance(valor, datetime):
        return valor.strftime('%Y-%m-%dT%H:%M:%S')   # formato ISO que entiende el pipe date de Angular
    if isinstance(valor, date):
        return valor.strftime('%Y-%m-%d')
    if isinstance(valor, timedelta):
        return str(valor)
    return valor


def fila_a_diccionario(cursor, fila):
    columnas = [columna[0] for columna in cursor.description]
    return {columna: limpiar(valor) for columna, valor in zip(columnas, fila)}


def consultar(cursor, sql, parametros=()):
    """Ejecuta un SELECT y regresa una lista de diccionarios."""
    cursor.execute(sql, parametros)
    return [fila_a_diccionario(cursor, fila) for fila in cursor.fetchall()]


def consultar_uno(cursor, sql, parametros=()):
    """Ejecuta un SELECT y regresa un diccionario (o None si no hay resultado)."""
    cursor.execute(sql, parametros)
    fila = cursor.fetchone()
    return fila_a_diccionario(cursor, fila) if fila else None


def campos_faltantes(datos, campos):
    """Regresa la lista de campos obligatorios que vienen vacíos."""
    return [
        campo for campo in campos
        if campo not in datos or datos[campo] is None or str(datos[campo]).strip() == ''
    ]


def texto(datos, campo, defecto=None):
    """Lee un campo de texto del JSON, quitando espacios. Vacío = defecto."""
    valor = datos.get(campo)
    if valor is None:
        return defecto
    valor = str(valor).strip()
    return valor if valor else defecto
