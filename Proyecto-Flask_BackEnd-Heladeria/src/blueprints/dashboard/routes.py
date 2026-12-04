"""M02 · Panel administrativo: indicadores, gráficas y alertas (solo lectura)."""
from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request

from database import mysql
from database.utils import consultar, consultar_uno

dashboard_bp = Blueprint('dashboard', __name__, url_prefix='/api/dashboard')

VENTA_VALIDA = "estado NOT IN ('Cancelado', 'No recogido', 'Pendiente de pago', 'Pago por verificar')"


def obtener_alertas(cursor):
    """Junta en una lista todo lo que necesita atención. Cada alerta indica a qué pantalla llevar."""
    alertas = []

    for insumo in consultar(cursor, """
        SELECT id_insumo, nombre, tipo, unidad, existencia, stock_minimo, piezas_por_presentacion,
               presentacion, estado_stock
        FROM v_stock_insumos WHERE activo = 1 AND estado_stock <> 'Suficiente'
        ORDER BY existencia / NULLIF(stock_minimo, 0)
    """):
        if insumo['tipo'] == 'empaque':
            existencia = f"{insumo['existencia'] / insumo['piezas_por_presentacion']:g} {insumo['presentacion']}"
            minimo = f"{insumo['stock_minimo'] / insumo['piezas_por_presentacion']:g}"
        else:
            existencia = f"{insumo['existencia']:g} {insumo['unidad']}"
            minimo = f"{insumo['stock_minimo']:g} {insumo['unidad']}"
        alertas.append({
            'tipo': 'Stock bajo', 'urgente': insumo['estado_stock'] == 'Stock bajo',
            'elemento': insumo['nombre'],
            'modulo': 'Inventario de ' + ('ingredientes' if insumo['tipo'] == 'ingrediente' else 'empaques'),
            'detalle': f"{existencia} (mín. {minimo})",
            'texto': f"{insumo['nombre']} bajo mínimo",
            'accion': 'Crear compra', 'ruta': '/admin/compras/nueva'
        })

    for lote in consultar(cursor, """
        SELECT i.nombre, l.codigo_lote, l.fecha_caducidad, DATEDIFF(l.fecha_caducidad, CURRENT_DATE) AS dias
        FROM lotes_insumo l INNER JOIN insumos i ON i.id_insumo = l.id_insumo
        WHERE l.cantidad_disponible > 0 AND l.fecha_caducidad IS NOT NULL
          AND l.fecha_caducidad <= CURRENT_DATE + INTERVAL 3 DAY
        ORDER BY l.fecha_caducidad
    """):
        vencido = lote['dias'] < 0
        alertas.append({
            'tipo': 'Caducidad', 'urgente': lote['dias'] <= 1,
            'elemento': lote['nombre'], 'modulo': 'Inventario de ingredientes',
            'detalle': ('Venció ' if vencido else 'Vence ') + lote['fecha_caducidad'][8:10] + '/' + lote['fecha_caducidad'][5:7],
            'texto': f"{lote['nombre']} " + ('ya venció' if vencido else f"caduca en {lote['dias']} días"),
            'accion': 'Ver lote', 'ruta': '/admin/ingredientes/caducidades'
        })

    for lote in consultar(cursor, """
        SELECT p.nombre, lp.codigo_lote, lp.fecha_caducidad, DATEDIFF(lp.fecha_caducidad, CURRENT_DATE) AS dias
        FROM lotes_producto lp INNER JOIN productos p ON p.id_producto = lp.id_producto
        WHERE lp.piezas_disponibles > 0 AND lp.fecha_caducidad <= CURRENT_DATE + INTERVAL 3 DAY
        ORDER BY lp.fecha_caducidad
    """):
        vencido = lote['dias'] < 0
        alertas.append({
            'tipo': 'Caducidad', 'urgente': lote['dias'] <= 1,
            'elemento': f"{lote['nombre']} (lote {lote['codigo_lote']})", 'modulo': 'Producto terminado',
            'detalle': ('Venció ' if vencido else 'Vence ') + lote['fecha_caducidad'][8:10] + '/' + lote['fecha_caducidad'][5:7],
            'texto': f"{lote['nombre']} lote {lote['codigo_lote']} " + ('ya venció' if vencido else f"vence en {lote['dias']} días"),
            'accion': 'Ver lote', 'ruta': '/admin/producto-terminado'
        })

    for congelador in consultar(cursor, """
        SELECT c.nombre, c.temperatura_meta,
               (SELECT b.temperatura FROM bitacora_temperatura b WHERE b.id_congelador = c.id_congelador
                ORDER BY b.fecha_hora DESC LIMIT 1) AS temperatura
        FROM congeladores c
    """):
        if congelador['temperatura'] is not None and congelador['temperatura'] > congelador['temperatura_meta']:
            alertas.append({
                'tipo': 'Congelador', 'urgente': True, 'elemento': congelador['nombre'], 'modulo': 'Producto terminado',
                'detalle': f"{congelador['temperatura']:g} °C (meta {congelador['temperatura_meta']:g} °C)",
                'texto': f"{congelador['nombre']} a {congelador['temperatura']:g} °C",
                'accion': 'Revisar', 'ruta': '/admin/congeladores'
            })

    for pedido in consultar(cursor, """
        SELECT id_pedido, estado, TIMESTAMPDIFF(MINUTE, fecha, NOW()) AS minutos FROM pedidos
        WHERE estado IN ('Pago por verificar', 'Listo para recoger')
           OR (estado = 'Recibido' AND fecha < NOW() - INTERVAL 30 MINUTE)
        ORDER BY fecha
    """):
        numero = '#' + str(pedido['id_pedido']).zfill(3)
        detalle = {
            'Pago por verificar': 'Comprobante por revisar',
            'Listo para recoger': f"Listo hace {pedido['minutos']} min",
        }.get(pedido['estado'], f"Recibido hace {pedido['minutos']} min")
        alertas.append({
            'tipo': 'Pedido', 'urgente': pedido['estado'] == 'Pago por verificar',
            'elemento': 'Pedido ' + numero, 'modulo': 'Pedidos', 'detalle': detalle,
            'texto': f"Pedido {numero}: {detalle.lower()}",
            'accion': 'Revisar' if pedido['estado'] == 'Pago por verificar' else 'Atender',
            'ruta': '/admin/pedidos'
        })

    for compra in consultar(cursor, """
        SELECT c.id_compra, p.nombre, c.fecha_entrega_esperada FROM compras c
        INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
        WHERE c.estado = 'En camino' AND c.fecha_entrega_esperada <= CURRENT_DATE
    """):
        folio = 'C-' + str(compra['id_compra']).zfill(3)
        alertas.append({
            'tipo': 'Compra', 'urgente': False, 'elemento': f"Compra {folio} ({compra['nombre']})", 'modulo': 'Compras',
            'detalle': 'Llega hoy', 'texto': f"Compra {folio} de {compra['nombre']} llega hoy",
            'accion': 'Recibir', 'ruta': f"/admin/compras/recibir/{compra['id_compra']}"
        })

    return alertas


@dashboard_bp.route('/', methods=['GET'])
def panel():
    cursor = None
    try:
        cursor = mysql.connection.cursor()

        ventas = consultar_uno(cursor, f"""
            SELECT COALESCE(SUM(total), 0) AS ventas_dia, COUNT(*) AS tickets
            FROM pedidos WHERE DATE(fecha) = CURRENT_DATE AND {VENTA_VALIDA}
        """)
        activos = consultar_uno(cursor, """
            SELECT COUNT(*) AS pedidos_activos,
                   COALESCE(SUM(estado IN ('En camino', 'Listo para recoger')), 0) AS en_camino
            FROM pedidos
            WHERE estado IN ('Pago por verificar', 'Recibido', 'En preparación', 'En camino', 'Listo para recoger')
        """)
        stock = consultar_uno(cursor, """
            SELECT COUNT(*) AS alertas_stock, COALESCE(SUM(estado_stock = 'Stock bajo'), 0) AS urgentes
            FROM v_stock_insumos WHERE activo = 1 AND estado_stock <> 'Suficiente'
        """)
        estrella = consultar_uno(cursor, f"""
            SELECT pr.nombre, SUM(d.cantidad) AS vendidas
            FROM detalle_pedido d
            INNER JOIN pedidos p ON p.id_pedido = d.id_pedido
            INNER JOIN productos pr ON pr.id_producto = d.id_producto
            WHERE p.fecha >= NOW() - INTERVAL 30 DAY AND p.{VENTA_VALIDA}
            GROUP BY pr.id_producto, pr.nombre ORDER BY vendidas DESC LIMIT 1
        """)

        # Gráfica: tipos de helado más vendidos (últimos 30 días)
        por_tipo = consultar(cursor, f"""
            SELECT t.tipo, COALESCE(SUM(x.cantidad), 0) AS vendidas
            FROM (SELECT 'Paletas' AS tipo UNION ALL SELECT 'Bolis' UNION ALL SELECT 'Troles'
                  UNION ALL SELECT 'Barquillos' UNION ALL SELECT 'Sándwiches') t
            LEFT JOIN (
                SELECT pr.tipo, d.cantidad FROM detalle_pedido d
                INNER JOIN pedidos p ON p.id_pedido = d.id_pedido
                INNER JOIN productos pr ON pr.id_producto = d.id_producto
                WHERE p.fecha >= NOW() - INTERVAL 30 DAY AND p.{VENTA_VALIDA}
            ) x ON x.tipo = t.tipo
            GROUP BY t.tipo
            ORDER BY FIELD(t.tipo,'Paletas','Bolis','Troles','Barquillos','Sándwiches')
        """)

        # Gráfica: ventas de los últimos 7 días
        ventas_semana = consultar(cursor, f"""
            SELECT DATE(fecha) AS dia, SUM(total) AS total FROM pedidos
            WHERE fecha >= CURRENT_DATE - INTERVAL 6 DAY AND {VENTA_VALIDA}
            GROUP BY DATE(fecha) ORDER BY dia
        """)

        alertas = obtener_alertas(cursor)
        panel = {
            **ventas, **activos, **stock,
            'producto_estrella': estrella['nombre'] if estrella else '—',
            'vendidas_estrella': estrella['vendidas'] if estrella else 0,
            'por_tipo': por_tipo,
            'ventas_semana': ventas_semana,
            'alertas': alertas[:5],
            'total_alertas': len(alertas)
        }
        return jsonify({'panel': panel, 'exito': True}), 200
    except Exception as ex:
        print('Error en el panel:', ex)
        return jsonify({'mensaje': 'Error al consultar el panel', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


@dashboard_bp.route('/alertas', methods=['GET'])
def alertas():
    cursor = None
    try:
        cursor = mysql.connection.cursor()
        lista = obtener_alertas(cursor)
        conteo = {}
        for alerta in lista:
            conteo[alerta['tipo']] = conteo.get(alerta['tipo'], 0) + 1
        return jsonify({'alertas': lista, 'conteo': conteo, 'total': len(lista), 'exito': True}), 200
    except Exception as ex:
        print('Error al consultar alertas:', ex)
        return jsonify({'mensaje': 'Error al consultar las alertas', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# ---------------- Gráficas con filtro de periodo ----------------
# ?periodo=dia | semana | mes | anio
#   dia    → hoy, por hora
#   semana → últimos 7 días, por día
#   mes    → últimos 30 días, por día
#   anio   → últimos 12 meses, por mes

TIPOS = ['Paletas', 'Bolis', 'Troles', 'Barquillos', 'Sándwiches']
MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']


def leer_periodo():
    periodo = request.args.get('periodo', 'mes')
    return periodo if periodo in ('dia', 'semana', 'mes', 'anio') else 'mes'


def condicion_periodo(periodo):
    """Parte del WHERE para filtrar los pedidos (p) del periodo"""
    if periodo == 'dia':
        return "DATE(p.fecha) = CURRENT_DATE"
    if periodo == 'semana':
        return "p.fecha >= CURRENT_DATE - INTERVAL 6 DAY"
    if periodo == 'mes':
        return "p.fecha >= CURRENT_DATE - INTERVAL 29 DAY"
    return "p.fecha >= DATE_FORMAT(CURRENT_DATE - INTERVAL 11 MONTH, '%%Y-%%m-01')"


def casillas(periodo, horas_con_venta):
    """Regresa [(clave, etiqueta)] de cada punto del eje X, aunque no haya ventas ese día/hora/mes"""
    ahora = datetime.now()
    if periodo == 'dia':
        inicio = min([9] + horas_con_venta)
        fin = max([21, ahora.hour] + horas_con_venta)
        return [(str(h), f'{h}:00') for h in range(inicio, fin + 1)]
    if periodo in ('semana', 'mes'):
        total = 7 if periodo == 'semana' else 30
        lista = []
        for i in range(total - 1, -1, -1):
            dia = (ahora - timedelta(days=i)).date()
            etiqueta = f'{DIAS[dia.weekday()]} {dia.day}' if periodo == 'semana' else f'{dia.day} {MESES[dia.month - 1]}'
            lista.append((dia.strftime('%Y-%m-%d'), etiqueta))
        return lista
    lista = []
    anio, mes = ahora.year, ahora.month
    for _ in range(12):
        lista.insert(0, (f'{anio}-{mes:02d}', f'{MESES[mes - 1]} {str(anio)[2:]}'))
        mes -= 1
        if mes == 0:
            anio, mes = anio - 1, 12
    return lista


# PRODUCTOS MÁS VENDIDOS del periodo (todos los productos activos, aunque vendan 0)
@dashboard_bp.route('/productos', methods=['GET'])
def productos_vendidos():
    cursor = None
    try:
        periodo = leer_periodo()
        cursor = mysql.connection.cursor()
        productos = consultar(cursor, f"""
            SELECT pr.id_producto, pr.nombre, pr.tipo,
                   COALESCE(SUM(x.cantidad), 0) AS vendidas, COALESCE(SUM(x.subtotal), 0) AS ingresos
            FROM productos pr
            LEFT JOIN (
                SELECT d.id_producto, d.cantidad, d.subtotal FROM detalle_pedido d
                INNER JOIN pedidos p ON p.id_pedido = d.id_pedido
                WHERE {condicion_periodo(periodo)} AND p.{VENTA_VALIDA}
            ) x ON x.id_producto = pr.id_producto
            WHERE pr.activo = 1
            GROUP BY pr.id_producto, pr.nombre, pr.tipo
            ORDER BY vendidas DESC, pr.nombre
        """, ())
        return jsonify({'productos': productos, 'periodo': periodo, 'exito': True}), 200
    except Exception as ex:
        print('Error en productos vendidos:', ex)
        return jsonify({'mensaje': 'Error al consultar los productos vendidos', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()


# VENTAS DEL PERIODO por tipo de helado (una línea por tipo + el total)
@dashboard_bp.route('/ventas', methods=['GET'])
def ventas_periodo():
    cursor = None
    try:
        periodo = leer_periodo()
        if periodo == 'dia':
            clave = "HOUR(p.fecha)"
        elif periodo == 'anio':
            clave = "DATE_FORMAT(p.fecha, '%%Y-%%m')"
        else:
            clave = "DATE_FORMAT(p.fecha, '%%Y-%%m-%%d')"

        cursor = mysql.connection.cursor()
        filas = consultar(cursor, f"""
            SELECT {clave} AS clave, pr.tipo, SUM(d.subtotal) AS ventas, SUM(d.cantidad) AS piezas
            FROM detalle_pedido d
            INNER JOIN pedidos p ON p.id_pedido = d.id_pedido
            INNER JOIN productos pr ON pr.id_producto = d.id_producto
            WHERE {condicion_periodo(periodo)} AND p.{VENTA_VALIDA}
            GROUP BY clave, pr.tipo
        """, ())

        horas = [int(f['clave']) for f in filas] if periodo == 'dia' else []
        ejes = casillas(periodo, horas)
        posicion = {c: i for i, (c, _) in enumerate(ejes)}
        series = {tipo: [0.0] * len(ejes) for tipo in TIPOS}
        piezas = [0] * len(ejes)
        for fila in filas:
            i = posicion.get(str(fila['clave']))
            if i is not None and fila['tipo'] in series:
                series[fila['tipo']][i] += float(fila['ventas'])
                piezas[i] += int(fila['piezas'])

        total = [round(sum(series[t][i] for t in TIPOS), 2) for i in range(len(ejes))]
        respuesta = {
            'periodo': periodo,
            'etiquetas': [e for _, e in ejes],
            'series': [{'nombre': t, 'datos': [round(v, 2) for v in series[t]]} for t in TIPOS],
            'total': total,
            'piezas': piezas,
            'suma': round(sum(total), 2),
            'suma_piezas': sum(piezas)
        }
        return jsonify({'ventas': respuesta, 'exito': True}), 200
    except Exception as ex:
        print('Error en ventas por periodo:', ex)
        return jsonify({'mensaje': 'Error al consultar las ventas', 'exito': False}), 500
    finally:
        if cursor is not None:
            cursor.close()
