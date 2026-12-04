"""
Lógica de inventario vinculado.

Todas las existencias se guardan por LOTES:
  - lotes_insumo   → ingredientes y empaques
  - lotes_producto → producto terminado (helados listos)

Nunca se modifica una existencia "a mano": cada entrada o salida pasa por
estas funciones, que actualizan el lote Y registran el movimiento en
`movimientos_inventario` (kardex).

Las salidas usan PEPS (primero en entrar, primero en salir): se toma
primero del lote que caduca antes.

IMPORTANTE: estas funciones NO hacen commit. Quien las llama debe hacer
mysql.connection.commit() al final, o rollback() si algo falla. Así una
operación grande (ej. terminar un lote) se guarda completa o no se guarda.
"""


def registrar_movimiento(cursor, tipo, tipo_item, id_item, id_lote, cantidad,
                         motivo=None, referencia=None, comentario=None, id_usuario=None):
    cursor.execute("""
        INSERT INTO movimientos_inventario
        (tipo, tipo_item, id_item, id_lote, cantidad, motivo, referencia, comentario, id_usuario)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, (tipo, tipo_item, id_item, id_lote, cantidad, motivo, referencia, comentario, id_usuario))


# ---------------------------------------------------------------------
# INSUMOS (ingredientes y empaques)
# ---------------------------------------------------------------------

def existencia_insumo(cursor, id_insumo, solo_vigentes=False):
    sql = "SELECT COALESCE(SUM(cantidad_disponible), 0) FROM lotes_insumo WHERE id_insumo = %s"
    if solo_vigentes:
        sql += " AND (fecha_caducidad IS NULL OR fecha_caducidad >= CURRENT_DATE)"
    cursor.execute(sql, (id_insumo,))
    return float(cursor.fetchone()[0])


def agregar_lote_insumo(cursor, id_insumo, cantidad, costo_unitario, codigo_lote,
                        fecha_caducidad=None, id_compra=None, tipo='entrada',
                        motivo=None, referencia=None, comentario=None, id_usuario=None):
    """Crea un lote nuevo (entrada de inventario). cantidad y costo en unidad base."""
    cantidad = round(float(cantidad), 3)
    if cantidad <= 0:
        return None

    cursor.execute("""
        INSERT INTO lotes_insumo
        (id_insumo, id_compra, codigo_lote, cantidad_inicial, cantidad_disponible,
         costo_unitario, fecha_caducidad)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
    """, (id_insumo, id_compra, codigo_lote, cantidad, cantidad, costo_unitario, fecha_caducidad))
    id_lote = cursor.lastrowid

    registrar_movimiento(cursor, tipo, 'insumo', id_insumo, id_lote, cantidad,
                         motivo, referencia, comentario, id_usuario)
    return id_lote


def descontar_insumo(cursor, id_insumo, cantidad, tipo='salida', motivo=None,
                     referencia=None, comentario=None, id_usuario=None, solo_vigentes=False):
    """
    Resta una cantidad (unidad base) usando PEPS.
    Regresa el costo de lo que se descontó.
    Lanza ValueError si no alcanza (y no descuenta nada).
    """
    cantidad = round(float(cantidad), 3)
    if cantidad <= 0:
        return 0.0

    sql = """
        SELECT id_lote, cantidad_disponible, costo_unitario
        FROM lotes_insumo
        WHERE id_insumo = %s AND cantidad_disponible > 0
    """
    if solo_vigentes:
        sql += " AND (fecha_caducidad IS NULL OR fecha_caducidad >= CURRENT_DATE)"
    # Primero el que caduca antes; los que no caducan (empaques) al final.
    sql += " ORDER BY fecha_caducidad IS NULL, fecha_caducidad, fecha_entrada, id_lote FOR UPDATE"

    cursor.execute(sql, (id_insumo,))
    lotes = cursor.fetchall()
    disponible = round(sum(float(lote[1]) for lote in lotes), 3)

    if disponible < cantidad:
        cursor.execute("SELECT nombre, unidad FROM insumos WHERE id_insumo = %s", (id_insumo,))
        insumo = cursor.fetchone()
        nombre, unidad = (insumo[0], insumo[1]) if insumo else ('insumo', '')
        raise ValueError(
            f"No hay suficiente {nombre}: se necesitan {cantidad:g} {unidad} y hay {disponible:g} {unidad}"
        )

    restante = cantidad
    costo = 0.0
    for id_lote, disponible_lote, costo_unitario in lotes:
        if restante <= 0:
            break
        usar = round(min(float(disponible_lote), restante), 3)
        cursor.execute("""
            UPDATE lotes_insumo
            SET cantidad_disponible = cantidad_disponible - %s
            WHERE id_lote = %s
        """, (usar, id_lote))
        registrar_movimiento(cursor, tipo, 'insumo', id_insumo, id_lote, -usar,
                             motivo, referencia, comentario, id_usuario)
        costo += usar * float(costo_unitario)
        restante = round(restante - usar, 3)

    return round(costo, 2)


# ---------------------------------------------------------------------
# PRODUCTO TERMINADO
# ---------------------------------------------------------------------

def existencia_producto(cursor, id_producto):
    cursor.execute("""
        SELECT COALESCE(SUM(piezas_disponibles), 0) FROM lotes_producto
        WHERE id_producto = %s AND fecha_caducidad >= CURRENT_DATE
    """, (id_producto,))
    return int(cursor.fetchone()[0])


def descontar_producto(cursor, id_producto, piezas, tipo='salida', motivo=None,
                       referencia=None, id_usuario=None, id_lote_producto=None):
    """
    Resta piezas de producto terminado con PEPS (solo lotes vigentes).
    Si se indica id_lote_producto, se descuenta solo de ese lote (útil para mermas).
    Regresa una lista de (id_lote_producto, piezas_usadas, costo_unitario).
    """
    piezas = int(piezas)
    if piezas <= 0:
        return []

    if id_lote_producto:
        cursor.execute("""
            SELECT id_lote_producto, piezas_disponibles, costo_unitario
            FROM lotes_producto
            WHERE id_lote_producto = %s AND id_producto = %s
            FOR UPDATE
        """, (id_lote_producto, id_producto))
    else:
        cursor.execute("""
            SELECT id_lote_producto, piezas_disponibles, costo_unitario
            FROM lotes_producto
            WHERE id_producto = %s AND piezas_disponibles > 0 AND fecha_caducidad >= CURRENT_DATE
            ORDER BY fecha_caducidad, id_lote_producto
            FOR UPDATE
        """, (id_producto,))
    lotes = cursor.fetchall()
    disponibles = sum(int(lote[1]) for lote in lotes)

    if disponibles < piezas:
        cursor.execute("SELECT nombre FROM productos WHERE id_producto = %s", (id_producto,))
        producto = cursor.fetchone()
        nombre = producto[0] if producto else 'producto'
        raise ValueError(f"Solo hay {disponibles} piezas disponibles de {nombre}")

    usados = []
    restante = piezas
    for id_lote, disponibles_lote, costo_unitario in lotes:
        if restante <= 0:
            break
        usar = min(int(disponibles_lote), restante)
        if usar <= 0:
            continue
        cursor.execute("""
            UPDATE lotes_producto
            SET piezas_disponibles = piezas_disponibles - %s
            WHERE id_lote_producto = %s
        """, (usar, id_lote))
        registrar_movimiento(cursor, tipo, 'producto', id_producto, id_lote, -usar,
                             motivo, referencia, None, id_usuario)
        usados.append((id_lote, usar, float(costo_unitario)))
        restante -= usar

    return usados


def regresar_piezas_pedido(cursor, id_pedido, motivo):
    """Regresa al inventario las piezas que un pedido tenía apartadas (cancelado / no recogido)."""
    cursor.execute("""
        SELECT pl.id_pedido_lote, pl.id_lote_producto, pl.piezas, d.id_producto
        FROM pedido_lotes pl
        INNER JOIN detalle_pedido d ON d.id_detalle = pl.id_detalle
        WHERE d.id_pedido = %s
    """, (id_pedido,))
    apartados = cursor.fetchall()

    for id_pedido_lote, id_lote, piezas, id_producto in apartados:
        cursor.execute("""
            UPDATE lotes_producto
            SET piezas_disponibles = piezas_disponibles + %s
            WHERE id_lote_producto = %s
        """, (piezas, id_lote))
        registrar_movimiento(cursor, 'entrada', 'producto', id_producto, id_lote, piezas,
                             motivo, 'Pedido #' + str(id_pedido).zfill(3))
        cursor.execute("DELETE FROM pedido_lotes WHERE id_pedido_lote = %s", (id_pedido_lote,))

    return len(apartados)


# ---------------------------------------------------------------------
# COSTOS DE RECETA
# ---------------------------------------------------------------------

def calcular_costo_receta(cursor, id_receta, piezas=None, precios=None):
    """
    Calcula el costo de producir una receta.
      piezas  → cuántas piezas (por defecto, lo que rinde la receta)
      precios → dict opcional {id_insumo: costo} para simular (Calculadora de costo)
    Regresa un diccionario con el desglose.
    """
    precios = precios or {}
    cursor.execute("""
        SELECT r.id_receta, r.rinde_piezas, r.costo_mano_obra, p.tipo, p.precio
        FROM recetas r INNER JOIN productos p ON p.id_producto = r.id_producto
        WHERE r.id_receta = %s
    """, (id_receta,))
    receta = cursor.fetchone()
    if receta is None:
        return None

    _, rinde, mano_obra, tipo_producto, precio_venta = receta
    piezas = int(piezas or rinde)
    factor = piezas / float(rinde)
    conceptos = []

    # Ingredientes de la receta (proporcionales)
    cursor.execute("""
        SELECT i.id_insumo, i.nombre, i.unidad, ri.cantidad, i.costo_referencia
        FROM receta_insumos ri INNER JOIN insumos i ON i.id_insumo = ri.id_insumo
        WHERE ri.id_receta = %s
        ORDER BY ri.id_receta_insumo
    """, (id_receta,))
    for id_insumo, nombre, unidad, cantidad, costo_ref in cursor.fetchall():
        costo_unit = float(precios.get(str(id_insumo), precios.get(id_insumo, costo_ref)))
        cant = round(float(cantidad) * factor, 3)
        conceptos.append({
            'id_insumo': id_insumo, 'concepto': nombre, 'tipo': 'ingrediente',
            'cantidad': cant, 'unidad': unidad, 'costo_unitario': round(costo_unit, 4),
            'costo': round(cant * costo_unit, 2)
        })

    # Empaques según la regla del tipo de producto
    cursor.execute("""
        SELECT i.id_insumo, i.nombre, re.cantidad_por_pieza, i.costo_referencia
        FROM reglas_empaque re INNER JOIN insumos i ON i.id_insumo = re.id_insumo
        WHERE re.tipo_producto = %s
        ORDER BY re.id_regla
    """, (tipo_producto,))
    for id_insumo, nombre, por_pieza, costo_ref in cursor.fetchall():
        costo_unit = float(precios.get(str(id_insumo), precios.get(id_insumo, costo_ref)))
        cant = round(float(por_pieza) * piezas, 3)
        conceptos.append({
            'id_insumo': id_insumo, 'concepto': nombre, 'tipo': 'empaque',
            'cantidad': cant, 'unidad': 'pieza', 'costo_unitario': round(costo_unit, 4),
            'costo': round(cant * costo_unit, 2)
        })

    costo_mano_obra = float(precios.get('mano_obra', mano_obra)) * factor
    conceptos.append({
        'id_insumo': None, 'concepto': 'Mano de obra y energía', 'tipo': 'mano_obra',
        'cantidad': round(factor, 2), 'unidad': 'lote', 'costo_unitario': float(precios.get('mano_obra', mano_obra)),
        'costo': round(costo_mano_obra, 2)
    })

    costo_total = round(sum(c['costo'] for c in conceptos), 2)
    costo_pieza = round(costo_total / piezas, 2) if piezas else 0
    precio_venta = float(precio_venta)
    margen = round(precio_venta - costo_pieza, 2)

    return {
        'piezas': piezas,
        'conceptos': conceptos,
        'costo_total': costo_total,
        'costo_pieza': costo_pieza,
        'precio_venta': precio_venta,
        'margen_pieza': margen,
        'margen_porcentaje': round(margen / precio_venta * 100, 1) if precio_venta else 0
    }


def insumos_necesarios(cursor, id_receta, piezas):
    """
    Lista de insumos (ingredientes + empaques) que necesita una orden de producción,
    con lo que hay en inventario. La usa la pantalla "Nueva orden de producción".
    """
    cursor.execute("""
        SELECT r.rinde_piezas, p.tipo FROM recetas r
        INNER JOIN productos p ON p.id_producto = r.id_producto
        WHERE r.id_receta = %s
    """, (id_receta,))
    receta = cursor.fetchone()
    if receta is None:
        return None

    rinde, tipo_producto = receta
    factor = int(piezas) / float(rinde)
    necesarios = {}

    cursor.execute("""
        SELECT i.id_insumo, i.nombre, i.unidad, ri.cantidad
        FROM receta_insumos ri INNER JOIN insumos i ON i.id_insumo = ri.id_insumo
        WHERE ri.id_receta = %s
    """, (id_receta,))
    for id_insumo, nombre, unidad, cantidad in cursor.fetchall():
        necesarios[id_insumo] = {'id_insumo': id_insumo, 'nombre': nombre, 'unidad': unidad,
                                 'tipo': 'ingrediente', 'necesita': round(float(cantidad) * factor, 3)}

    cursor.execute("""
        SELECT i.id_insumo, i.nombre, i.unidad, re.cantidad_por_pieza
        FROM reglas_empaque re INNER JOIN insumos i ON i.id_insumo = re.id_insumo
        WHERE re.tipo_producto = %s
    """, (tipo_producto,))
    for id_insumo, nombre, unidad, por_pieza in cursor.fetchall():
        cantidad = round(float(por_pieza) * int(piezas), 3)
        if id_insumo in necesarios:
            necesarios[id_insumo]['necesita'] += cantidad
        else:
            necesarios[id_insumo] = {'id_insumo': id_insumo, 'nombre': nombre, 'unidad': unidad,
                                     'tipo': 'empaque', 'necesita': cantidad}

    lista = []
    for item in necesarios.values():
        item['hay'] = existencia_insumo(cursor, item['id_insumo'], solo_vigentes=True)
        item['alcanza'] = item['hay'] >= item['necesita']
        item['faltan'] = 0 if item['alcanza'] else round(item['necesita'] - item['hay'], 3)
        lista.append(item)
    return lista
