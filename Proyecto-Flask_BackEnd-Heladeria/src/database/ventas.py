"""
Reglas de venta de la tienda: cálculo del carrito, cupones y límite de pago en efectivo.
Los precios SIEMPRE se toman de la base de datos (nunca se confía en lo que manda Angular).
"""


def calcular_carrito(cursor, items, codigo_cupon=None, tipo_entrega='domicilio', costo_envio=20.0):
    """
    items = [{id_producto, cantidad}]
    Regresa {lineas, subtotal, descuento, envio, total, cupon, mensaje_cupon}
    Lanza ValueError si un producto no existe o no hay piezas suficientes.
    """
    if not isinstance(items, list) or len(items) == 0:
        raise ValueError('El carrito está vacío')

    # Si el mismo producto viene dos veces, se suman las cantidades
    cantidades = {}
    for item in items:
        try:
            id_producto = int(item['id_producto'])
            cantidad = int(item['cantidad'])
        except (KeyError, TypeError, ValueError):
            raise ValueError('Revisa las cantidades del carrito')
        if cantidad <= 0:
            raise ValueError('Las cantidades deben ser mayores a 0')
        cantidades[id_producto] = cantidades.get(id_producto, 0) + cantidad

    lineas = []
    for id_producto, cantidad in cantidades.items():
        cursor.execute("""
            SELECT id_producto, nombre, tipo, precio, disponibles, activo, precio_paquete6, imagen
            FROM v_stock_productos WHERE id_producto = %s
        """, (id_producto,))
        fila = cursor.fetchone()
        if fila is None or not fila[5]:
            raise ValueError('Uno de los productos ya no está disponible')
        _, nombre, tipo, precio, disponibles, _, precio_paquete, imagen = fila
        if cantidad > int(disponibles):
            raise ValueError(f'Solo quedan {int(disponibles)} piezas de {nombre}')
        precio = float(precio)

        # Cada 6 piezas del mismo helado se cobran a precio de paquete (si el producto lo tiene)
        paquetes = cantidad // 6 if precio_paquete else 0
        sueltas = cantidad - paquetes * 6
        subtotal_linea = round(paquetes * float(precio_paquete or 0) + sueltas * precio, 2)

        lineas.append({
            'id_producto': id_producto, 'nombre': nombre, 'tipo': tipo, 'cantidad': cantidad,
            'precio_unitario': precio, 'paquetes': paquetes, 'sueltas': sueltas,
            'subtotal': subtotal_linea, 'disponibles': int(disponibles), 'imagen': imagen
        })

    subtotal = round(sum(l['subtotal'] for l in lineas), 2)
    descuento = 0.0
    cupon = None
    mensaje_cupon = None

    if codigo_cupon:
        cursor.execute("""
            SELECT id_cupon, codigo, descripcion, tipo, valor, tipo_producto
            FROM cupones WHERE codigo = %s AND activo = 1
        """, (str(codigo_cupon).strip().upper(),))
        fila = cursor.fetchone()
        if fila is None:
            raise ValueError('El cupón no existe o ya no está vigente')
        id_cupon, codigo, descripcion, tipo_cupon, valor, tipo_producto = fila
        aplica = [l for l in lineas if not tipo_producto or l['tipo'] == tipo_producto]
        base = sum(l['subtotal'] for l in aplica)

        if tipo_cupon == '2x1':
            # el 2x1 aplica solo a las piezas sueltas (los paquetes ya tienen su precio especial)
            descuento = sum((l['sueltas'] // 2) * l['precio_unitario'] for l in aplica)
        elif tipo_cupon == 'porcentaje':
            descuento = base * float(valor) / 100
        else:
            descuento = min(float(valor), base)

        descuento = round(descuento, 2)
        cupon = {'id_cupon': id_cupon, 'codigo': codigo, 'descripcion': descripcion}
        mensaje_cupon = (f'Cupón aplicado: {descripcion}' if descuento > 0
                         else f'El cupón {codigo} no aplica a los productos de tu carrito')

    envio = round(float(costo_envio), 2) if tipo_entrega == 'domicilio' else 0.0
    total = round(subtotal - descuento + envio, 2)

    return {'lineas': lineas, 'subtotal': subtotal, 'descuento': descuento, 'envio': envio,
            'total': total, 'cupon': cupon, 'mensaje_cupon': mensaje_cupon}


def limite_efectivo(cursor, id_usuario, config):
    """
    Pago en efectivo (solo para RECOGER EN TIENDA):
      - Bloqueado en la primera compra.
      - Cada pedido entregado suma $100 al límite (LIMITE_EFECTIVO_POR_COMPRA).
      - Cada pedido no recogido resta 2 compras (PENALIZACION_NO_RECOGIDO).
      - Tope de $1,000 (LIMITE_EFECTIVO_MAXIMO).
    """
    cursor.execute("""
        SELECT COALESCE(SUM(estado = 'Entregado'), 0), COALESCE(SUM(estado = 'No recogido'), 0)
        FROM pedidos WHERE id_usuario = %s
    """, (id_usuario,))
    entregados, no_recogidos = (int(x) for x in cursor.fetchone())

    validas = entregados - no_recogidos * config['PENALIZACION_NO_RECOGIDO']
    limite = min(max(validas, 0) * config['LIMITE_EFECTIVO_POR_COMPRA'], config['LIMITE_EFECTIVO_MAXIMO'])
    habilitado = validas >= 1

    if habilitado:
        mensaje = f'Puedes pagar en efectivo al recoger hasta ${limite:,.0f}'
    elif entregados == 0:
        mensaje = 'El pago en efectivo se desbloquea después de tu primera compra'
    else:
        mensaje = 'Por pedidos no recogidos, el pago en efectivo está bloqueado'

    return {'entregados': entregados, 'no_recogidos': no_recogidos, 'compras_validas': validas,
            'habilitado': habilitado, 'limite': limite,
            'maximo': config['LIMITE_EFECTIVO_MAXIMO'], 'mensaje': mensaje}
