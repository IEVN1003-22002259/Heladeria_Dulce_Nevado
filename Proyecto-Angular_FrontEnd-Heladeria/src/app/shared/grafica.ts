import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild } from '@angular/core';
import * as echarts from 'echarts';

/**
 * Gráfica con Apache ECharts.
 * Uso: <app-grafica [opciones]="opcionesGrafica" alto="280px"></app-grafica>
 * "opciones" es el objeto de configuración de ECharts (https://echarts.apache.org/es/option.html).
 */
@Component({
  selector: 'app-grafica',
  template: `<div #contenedor class="w-full" [style.height]="alto"></div>`,
})
export class Grafica implements AfterViewInit, OnChanges, OnDestroy {

  @Input() opciones: any = {};
  @Input() alto: string = '280px';

  @ViewChild('contenedor', { static: true }) contenedor!: ElementRef<HTMLDivElement>;

  private grafica: any = null;
  private observador: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    this.grafica = echarts.init(this.contenedor.nativeElement);
    this.grafica.setOption(this.opciones);
    // Se ajusta sola cuando cambia el tamaño de la pantalla
    this.observador = new ResizeObserver(() => this.grafica?.resize());
    this.observador.observe(this.contenedor.nativeElement);
  }

  ngOnChanges(): void {
    if (this.grafica) {
      this.grafica.setOption(this.opciones, true);
    }
  }

  ngOnDestroy(): void {
    this.observador?.disconnect();
    this.grafica?.dispose();
  }
}

/** Colores de la marca para las gráficas */
export const COLORES_GRAFICA = ['#F49BAB', '#9FE0C9', '#A78BDA', '#F2C48D', '#B9D7F5', '#EF8495'];

/** Opciones listas para una gráfica de barras sencilla con el estilo de Figma */
export function opcionesBarras(etiquetas: string[], valores: number[], nombre: string = '', formato: string = '{c}'): any {
  return {
    grid: { left: 8, right: 8, top: 30, bottom: 8, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category', data: etiquetas,
      axisTick: { show: false }, axisLine: { lineStyle: { color: '#E5E1DA' } },
      axisLabel: { color: '#555', fontFamily: 'Inter' }
    },
    yAxis: { type: 'value', show: false },
    series: [{
      name: nombre, type: 'bar', barWidth: '50%',
      data: valores.map((valor, i) => ({ value: valor, itemStyle: { color: i % 2 === 0 ? '#F49BAB' : '#A8E6D0', borderRadius: [10, 10, 0, 0] } })),
      label: { show: true, position: 'top', fontWeight: 'bold', color: '#3A3A3A', fontFamily: 'Inter', formatter: formato }
    }]
  };
}

/** Opciones para una gráfica de dona */
export function opcionesDona(datos: { name: string; value: number }[], formato: string = '{b}: {d}%'): any {
  return {
    color: COLORES_GRAFICA,
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { type: 'scroll', bottom: 0, icon: 'circle', textStyle: { fontFamily: 'Inter', color: '#444' } },
    series: [{
      type: 'pie', radius: ['45%', '70%'], center: ['50%', '45%'],
      itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 6 },
      label: { show: false, formatter: formato },
      data: datos
    }]
  };
}
