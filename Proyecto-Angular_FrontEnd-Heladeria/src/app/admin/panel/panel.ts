import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../admin.service';
import { AvisosService } from '../../core/avisos.service';
import { Alerta } from '../../core/modelos';
import { Grafica, opcionesBarras } from '../../shared/grafica';
import { Icono } from '../../shared/icono';
import { EstadoColorPipe } from '../../shared/estado.pipe';
import { Acceso, accesosElegidos } from './accesos-datos';

interface DatosPanel {
  ventas_dia: number;
  tickets: number;
  pedidos_activos: number;
  en_camino: number;
  alertas_stock: number;
  urgentes: number;
  producto_estrella: string;
  vendidas_estrella: number;
  por_tipo: { tipo: string; vendidas: number }[];
  alertas: Alerta[];
  total_alertas: number;
}

interface ProductoVendido {
  id_producto: number;
  nombre: string;
  tipo: string;
  vendidas: number;
  ingresos: number;
}

interface VentasPeriodo {
  etiquetas: string[];
  series: { nombre: string; datos: number[] }[];
  total: number[];
  piezas: number[];
  suma: number;
  suma_piezas: number;
}

/** Un elemento de la leyenda que se puede prender o apagar */
export interface ElementoLeyenda {
  clave: string;
  nombre: string;
  color: string;
  valor?: string;
}

export const PERIODOS = [
  { valor: 'dia', texto: 'Día', descripcion: 'de hoy' },
  { valor: 'semana', texto: 'Semana', descripcion: 'de los últimos 7 días' },
  { valor: 'mes', texto: 'Mes', descripcion: 'de los últimos 30 días' },
  { valor: 'anio', texto: 'Año', descripcion: 'de los últimos 12 meses' },
];

/** Colores fijos por tipo de helado (para que siempre se vean igual) */
const COLOR_TIPO: Record<string, string> = {
  Paletas: '#EF8495', Bolis: '#3DBB94', Troles: '#A78BDA', Barquillos: '#EBA54F', 'Sándwiches': '#5E9FE0', Total: '#3A3A3A'
};

const pesos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const pesosExactos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Color distinto para cada producto (se reparte el círculo de colores) */
function colorProducto(indice: number): string {
  const tono = Math.round((indice * 137.5 + 340) % 360);
  return `hsl(${tono}, 62%, ${indice % 2 === 0 ? 66 : 58}%)`;
}

@Component({
  selector: 'app-panel',
  imports: [CurrencyPipe, DatePipe, RouterLink, Grafica, Icono, EstadoColorPipe],
  templateUrl: './panel.html',
})
export class Panel implements OnInit {

  hoy = new Date();
  panel: DatosPanel | null = null;
  graficaTipos: any = {};
  accesos: Acceso[] = accesosElegidos().slice(0, 4);
  periodos = PERIODOS;

  // ---- Productos más vendidos ----
  periodoProductos: string = 'mes';
  vistaProductos: 'barras' | 'pastel' = 'barras';
  productos: ProductoVendido[] = [];
  leyendaProductos: ElementoLeyenda[] = [];
  ocultosProductos = new Set<string>();
  graficaProductos: any = {};
  altoProductos: string = '320px';
  cargandoProductos: boolean = true;

  // ---- Ventas por periodo ----
  periodoVentas: string = 'semana';
  vistaVentas: 'tipos' | 'total' = 'tipos';
  ventas: VentasPeriodo | null = null;
  leyendaVentas: ElementoLeyenda[] = [];
  ocultasVentas = new Set<string>();
  graficaVentas: any = {};
  cargandoVentas: boolean = true;

  constructor(
    private admin: AdminService,
    private avisos: AvisosService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.admin.getPanel().subscribe({
      next: (respuesta) => {
        this.panel = respuesta.panel;
        this.armarGraficaTipos();
        this.cdr.detectChanges();
      },
      error: (error) => this.avisos.error(error, 'No se pudo cargar el panel')
    });
    this.cargarProductos();
    this.cargarVentas();
  }

  descripcion(periodo: string): string {
    return PERIODOS.find(p => p.valor === periodo)?.descripcion || '';
  }

  armarGraficaTipos(): void {
    if (!this.panel) { return; }
    // Barras: tipos de helado más vendidos (como en Figma)
    this.graficaTipos = opcionesBarras(
      this.panel.por_tipo.map(t => t.tipo),
      this.panel.por_tipo.map(t => t.vendidas),
      'Piezas vendidas'
    );
  }

  // ================= Productos más vendidos =================

  cambiarPeriodoProductos(periodo: string): void {
    this.periodoProductos = periodo;
    this.cargarProductos();
  }

  cargarProductos(): void {
    this.cargandoProductos = true;
    this.admin.getProductosVendidos(this.periodoProductos).subscribe({
      next: (respuesta) => {
        this.productos = respuesta.productos;
        // El color se asigna por id para que no cambie al cambiar de periodo
        const ordenados = [...this.productos].sort((a, b) => a.id_producto - b.id_producto);
        const colores = new Map(ordenados.map((p, i) => [p.id_producto, colorProducto(i)]));
        this.leyendaProductos = this.productos.map(p => ({
          clave: String(p.id_producto), nombre: p.nombre, color: colores.get(p.id_producto)!, valor: String(p.vendidas)
        }));
        this.cargandoProductos = false;
        this.armarGraficaProductos();
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargandoProductos = false;
        this.avisos.error(error, 'No se pudo cargar la gráfica de productos');
        this.cdr.detectChanges();
      }
    });
  }

  cambiarVista(vista: 'barras' | 'pastel'): void {
    this.vistaProductos = vista;
    this.armarGraficaProductos();
  }

  alternarProducto(clave: string): void {
    this.alternar(this.ocultosProductos, clave);
    this.armarGraficaProductos();
  }

  todosProductos(mostrar: boolean): void {
    this.ocultosProductos = new Set(mostrar ? [] : this.leyendaProductos.map(e => e.clave));
    this.armarGraficaProductos();
  }

  get productosVisibles(): number {
    return this.leyendaProductos.length - this.ocultosProductos.size;
  }

  armarGraficaProductos(): void {
    const visibles = this.productos
      .filter(p => !this.ocultosProductos.has(String(p.id_producto)))
      .map(p => ({ ...p, color: this.leyendaProductos.find(e => e.clave === String(p.id_producto))!.color }));

    if (this.vistaProductos === 'pastel') {
      this.altoProductos = '340px';
      this.graficaProductos = {
        tooltip: { trigger: 'item', formatter: (d: any) => `${d.name}<br><b>${d.value} piezas</b> (${d.percent}%)` },
        series: [{
          type: 'pie', radius: ['38%', '68%'], center: ['50%', '50%'], minAngle: 2,
          itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 5 },
          label: {
            color: '#3A3A3A', fontFamily: 'Inter', fontSize: 11,
            formatter: (d: any) => d.percent >= 4 ? `${d.name}\n${d.percent}%` : ''
          },
          labelLine: { length: 8, length2: 6 },
          labelLayout: { hideOverlap: true },
          data: visibles.filter(p => p.vendidas > 0).map(p => ({ name: p.nombre, value: p.vendidas, itemStyle: { color: p.color } }))
        }]
      };
      return;
    }

    // Barras horizontales: el más vendido arriba; la altura crece con el número de productos
    this.altoProductos = Math.max(220, visibles.length * 30 + 40) + 'px';
    this.graficaProductos = {
      grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow' },
        formatter: (d: any) => {
          const p = visibles[d[0].dataIndex];
          return `${p.nombre}<br><b>${p.vendidas} piezas</b> · ${pesosExactos.format(p.ingresos)}`;
        }
      },
      xAxis: { type: 'value', splitLine: { lineStyle: { color: '#F0EDE8' } }, axisLabel: { color: '#555', fontFamily: 'Inter' }, minInterval: 1 },
      yAxis: {
        type: 'category', inverse: true, data: visibles.map(p => p.nombre),
        axisTick: { show: false }, axisLine: { lineStyle: { color: '#E5E1DA' } },
        axisLabel: { color: '#3A3A3A', fontFamily: 'Inter', fontSize: 12, width: window.innerWidth < 640 ? 100 : 160, overflow: 'truncate' }
      },
      series: [{
        type: 'bar', barMaxWidth: 20,
        data: visibles.map(p => ({ value: p.vendidas, itemStyle: { color: p.color, borderRadius: [0, 8, 8, 0] } })),
        label: { show: true, position: 'right', color: '#3A3A3A', fontWeight: 'bold', fontFamily: 'Inter' }
      }]
    };
  }

  // ================= Ventas por periodo =================

  cambiarPeriodoVentas(periodo: string): void {
    this.periodoVentas = periodo;
    this.cargarVentas();
  }

  cargarVentas(): void {
    this.cargandoVentas = true;
    this.admin.getVentasPeriodo(this.periodoVentas).subscribe({
      next: (respuesta) => {
        this.ventas = respuesta.ventas;
        const suma = (datos: number[]) => datos.reduce((a, b) => a + b, 0);
        this.leyendaVentas = [
          { clave: 'Total', nombre: 'Total', color: COLOR_TIPO['Total'], valor: pesos.format(this.ventas!.suma) },
          ...this.ventas!.series.map(s => ({ clave: s.nombre, nombre: s.nombre, color: COLOR_TIPO[s.nombre] || '#999', valor: pesos.format(suma(s.datos)) }))
        ];
        this.cargandoVentas = false;
        this.armarGraficaVentas();
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.cargandoVentas = false;
        this.avisos.error(error, 'No se pudo cargar la gráfica de ventas');
        this.cdr.detectChanges();
      }
    });
  }

  alternarSerie(clave: string): void {
    this.alternar(this.ocultasVentas, clave);
    this.armarGraficaVentas();
  }

  todasSeries(mostrar: boolean): void {
    this.ocultasVentas = new Set(mostrar ? [] : this.leyendaTipos.map(e => e.clave));
    this.armarGraficaVentas();
  }

  get tiposVisibles(): number {
    return this.leyendaTipos.filter(e => !this.ocultasVentas.has(e.clave)).length;
  }

  /** "tipos": barras apiladas por tipo de helado · "total": una sola línea con la tendencia */
  cambiarVistaVentas(vista: 'tipos' | 'total'): void {
    this.vistaVentas = vista;
    this.armarGraficaVentas();
  }

  /** En la vista por tipo, la leyenda solo lleva los tipos (el total se ve arriba de cada barra) */
  get leyendaTipos(): ElementoLeyenda[] {
    return this.leyendaVentas.filter(e => e.clave !== 'Total');
  }

  armarGraficaVentas(): void {
    if (!this.ventas) { return; }
    const v = this.ventas;
    const puntos = v.etiquetas.length;
    const muchos = puntos > 14;

    // Eje X: si hay muchos días, se muestra una etiqueta sí y otra no (o cada 3) para que no se encimen
    const cada = puntos > 20 ? 2 : 0;
    const ejeX = {
      type: 'category', data: v.etiquetas,
      axisTick: { show: false }, axisLine: { lineStyle: { color: '#D9D4CC' } },
      axisLabel: { color: '#4A4A4A', fontFamily: 'Inter', fontSize: 11, interval: cada, hideOverlap: true, margin: 12 }
    };
    const ejeY = {
      type: 'value', splitNumber: 4,
      splitLine: { lineStyle: { color: '#EEEAE4', type: 'dashed' } },
      axisLabel: { color: '#6B6B6B', fontFamily: 'Inter', formatter: (n: number) => this.compacto(n) }
    };
    const base = {
      grid: { left: 4, right: 12, top: 28, bottom: 4, containLabel: true },
      animationDuration: 500
    };

    if (this.vistaVentas === 'total') {
      this.graficaVentas = {
        ...base,
        tooltip: {
          trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: '#C9C2B8' } },
          formatter: (d: any) => `<b>${d[0].axisValue}</b><br>Total: <b>${pesosExactos.format(d[0].value)}</b><br>${v.piezas[d[0].dataIndex]} piezas`
        },
        xAxis: { ...ejeX, boundaryGap: false },
        yAxis: ejeY,
        series: [{
          name: 'Total', type: 'line', data: v.total, smooth: 0.35,
          symbol: 'circle', symbolSize: 7, showSymbol: !muchos,
          lineStyle: { color: '#EF8495', width: 3 }, itemStyle: { color: '#EF8495', borderColor: '#fff', borderWidth: 2 },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(239,132,149,.30)' }, { offset: 1, color: 'rgba(239,132,149,0)' }] } },
          markLine: puntos > 1 ? {
            symbol: 'none', silent: true, lineStyle: { color: '#A8A29A', type: 'dashed' },
            label: { formatter: (d: any) => 'Promedio ' + this.compacto(d.value), color: '#6B6B6B', fontFamily: 'Inter', fontSize: 11, position: 'insideEndTop' },
            data: [{ type: 'average' }]
          } : undefined
        }]
      };
      return;
    }

    // Barras apiladas: una capa por tipo de helado visible
    const visibles = v.series.filter(s => !this.ocultasVentas.has(s.nombre));
    const totales = v.etiquetas.map((_, i) => visibles.reduce((suma, s) => suma + s.datos[i], 0));
    const series: any[] = visibles.map((s, k) => ({
      name: s.nombre, type: 'bar', stack: 'ventas', data: s.datos,
      barMaxWidth: muchos ? 18 : 42, barCategoryGap: muchos ? '30%' : '40%',
      itemStyle: { color: COLOR_TIPO[s.nombre] || '#999', borderRadius: k === visibles.length - 1 ? [6, 6, 0, 0] : 0 },
      emphasis: { focus: 'series' }
    }));
    // El total arriba de cada barra (solo si caben, para no amontonar)
    if (!muchos && visibles.length > 0) {
      series.push({
        name: 'Total', type: 'bar', stack: 'ventas', data: totales.map(() => 0), silent: true, tooltip: { show: false },
        label: {
          show: true, position: 'top', color: '#3A3A3A', fontFamily: 'Inter', fontWeight: 'bold', fontSize: 11,
          formatter: (d: any) => totales[d.dataIndex] > 0 ? this.compacto(totales[d.dataIndex]) : ''
        }
      });
    }
    this.graficaVentas = {
      ...base,
      tooltip: {
        trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(0,0,0,.04)' } },
        formatter: (d: any[]) => {
          const filas = d.filter(x => x.seriesName !== 'Total' && x.value > 0).sort((a, b) => b.value - a.value)
            .map(x => `${x.marker} ${x.seriesName}: <b>${pesosExactos.format(x.value)}</b>`).join('<br>');
          return `<b>${d[0].axisValue}</b><br>${filas || 'Sin ventas'}<br><span style="color:#888">Total: ${pesosExactos.format(totales[d[0].dataIndex])}</span>`;
        }
      },
      xAxis: ejeX,
      yAxis: ejeY,
      series
    };
  }

  /** $1,250 → "$1.3 mil" para que los números del eje no ocupen mucho */
  private compacto(n: number): string {
    if (Math.abs(n) >= 1000) {
      return '$' + (n / 1000).toLocaleString('es-MX', { maximumFractionDigits: 1 }) + ' mil';
    }
    return pesos.format(n);
  }

  private alternar(conjunto: Set<string>, clave: string): void {
    if (conjunto.has(clave)) {
      conjunto.delete(clave);
    } else {
      conjunto.add(clave);
    }
  }
}
