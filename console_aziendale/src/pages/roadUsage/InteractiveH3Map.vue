<template>
  <div class="h3-map-wrapper">
    <l-map ref="map" style="height: 100%; width: 100%;" :zoom="zoom" :center="center" @click="emitClick">
      <l-tile-layer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap"></l-tile-layer>

      <l-geo-json
        v-if="geoData"
        :key="layerKey"
        :geojson="geoData"
        :options="geoJsonOptions"
      ></l-geo-json>

      <!-- Cella selezionata (partenza/destinazione) -->
      <l-polygon
        v-if="selectedCellBoundary"
        :lat-lngs="selectedCellBoundary"
        color="#ff0000"
        :weight="3"
        :fill="false"
      ></l-polygon>
    </l-map>

    <!-- Legenda -->
    <div v-if="legend.length" class="h3-legend">
      <div class="h3-legend-title">{{ valueLabel }}</div>
      <div v-for="(item, i) in legend" :key="i" class="h3-legend-row">
        <span class="h3-legend-swatch" :style="{ background: item.color }"></span>
        {{ item.label }}
      </div>
    </div>
  </div>
</template>

<script>
import L from 'leaflet';
import { LMap, LTileLayer, LGeoJson, LPolygon } from 'vue2-leaflet';
import { cellToBoundary } from 'h3-js';

// Palette YlOrRd (come chroma.scale('YlOrRd') nel progetto analytics)
const PALETTE = ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#bd0026', '#800026'];

export default {
  components: { LMap, LTileLayer, LGeoJson, LPolygon },
  props: {
    geoData: { type: Object, default: null },
    // proprietà della feature da usare per il colore: avg_duration | unique_users | tracks
    valueKey: { type: String, default: 'tracks' },
    valueLabel: { type: String, default: '' },
    selectedCell: { type: String, default: null },
    formatValue: { type: Function, default: v => String(Math.round(v)) },
  },
  data() {
    return {
      zoom: 12,
      center: [46.06, 11.12],
      layerKey: 0,
    };
  },
  computed: {
    values() {
      const features = (this.geoData && this.geoData.features) || [];
      return features
        .map(f => Number((f.properties || {})[this.valueKey]))
        .filter(v => !isNaN(v));
    },
    // limiti per classi a quantili (equivalente a chroma.limits(vals, 'q', n))
    breaks() {
      const sorted = [...this.values].sort((a, b) => a - b);
      if (!sorted.length) return [];
      const n = PALETTE.length;
      const breaks = [];
      for (let i = 1; i < n; i++) {
        breaks.push(sorted[Math.min(sorted.length - 1, Math.floor((i * sorted.length) / n))]);
      }
      return breaks;
    },
    legend() {
      if (!this.values.length) return [];
      const min = Math.min(...this.values);
      const max = Math.max(...this.values);
      const bounds = [min, ...this.breaks, max];
      const items = [];
      for (let i = 0; i < PALETTE.length; i++) {
        const from = bounds[i];
        const to = bounds[i + 1];
        // salta le classi vuote (quando molti valori coincidono)
        if (i > 0 && from === bounds[i - 1] && to === from) continue;
        items.push({ color: PALETTE[i], label: `${this.formatValue(from)} – ${this.formatValue(to)}` });
      }
      return items;
    },
    selectedCellBoundary() {
      if (!this.selectedCell) return null;
      try {
        return cellToBoundary(this.selectedCell);
      } catch (e) {
        return null;
      }
    },
    geoJsonOptions() {
      return {
        style: feature => ({
          color: '#000000',
          weight: 1,
          fillColor: this.colorFor(Number((feature.properties || {})[this.valueKey]) || 0),
          fillOpacity: 0.75,
        }),
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          const rows = [];
          if (p.tracks !== undefined) rows.push(`<b>Viaggi:</b> ${p.tracks}`);
          if (p.unique_users !== undefined) rows.push(`<b>Utenti:</b> ${p.unique_users}`);
          if (p.avg_duration !== undefined) rows.push(`<b>Durata media:</b> ${this.formatDuration(p.avg_duration)}`);
          if (rows.length) layer.bindTooltip(rows.join('<br>'), { sticky: true });
        },
      };
    },
  },
  watch: {
    geoData() {
      // forza il ridisegno del layer (LGeoJson non riapplica lo stile)
      this.layerKey++;
      this.$nextTick(this.fitToData);
    },
  },
  methods: {
    colorFor(v) {
      let idx = 0;
      while (idx < this.breaks.length && v >= this.breaks[idx]) idx++;
      return PALETTE[Math.min(idx, PALETTE.length - 1)];
    },
    formatDuration(sec) {
      const s = Number(sec) || 0;
      const m = Math.floor(s / 60);
      return m > 0 ? `${m} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`;
    },
    fitToData() {
      if (!this.geoData || !this.geoData.features || !this.geoData.features.length) return;
      const bounds = L.geoJSON(this.geoData).getBounds();
      if (bounds.isValid() && this.$refs.map) this.$refs.map.mapObject.fitBounds(bounds);
    },
    emitClick(e) {
      this.$emit('map-click', e.latlng);
    },
  },
};
</script>

<style scoped>
.h3-map-wrapper {
  position: relative;
  height: 100%;
  width: 100%;
}
.h3-legend {
  position: absolute;
  bottom: 20px;
  right: 10px;
  z-index: 1000;
  background: rgba(255, 255, 255, 0.92);
  padding: 8px 10px;
  border-radius: 6px;
  box-shadow: 0 1px 5px rgba(0, 0, 0, 0.3);
  font-size: 12px;
  line-height: 18px;
}
.h3-legend-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.h3-legend-swatch {
  display: inline-block;
  width: 14px;
  height: 14px;
  margin-right: 6px;
  vertical-align: middle;
  border: 1px solid #999;
}
</style>
