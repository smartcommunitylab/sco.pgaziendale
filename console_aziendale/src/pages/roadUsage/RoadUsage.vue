<template>
  <div class="h-100 d-flex flex-column">
    <v-card class="mb-4">
      <v-card-text>
        <v-row align="center">
          <v-col cols="3">
            <v-select
              v-model="selectedCampaign"
              :items="campaignsList"
              item-text="title"
              item-value="id"
              label="Campagna"
              outlined hide-details dense
            ></v-select>
          </v-col>
          <v-col cols="2">
            <v-select
              v-model="timeSlot"
              :items="timeSlots"
              label="Fascia oraria"
              outlined hide-details dense
            ></v-select>
          </v-col>
          <v-col cols="2" v-if="activeTab === 2">
            <v-select
              v-model="mode"
              :items="modes"
              label="Mezzo"
              outlined hide-details dense
            ></v-select>
          </v-col>
          <v-col cols="2" v-else>
            <v-btn-toggle v-model="isDeparture" mandatory dense color="primary">
              <v-btn :value="true" small>Partenza</v-btn>
              <v-btn :value="false" small>Destinazione</v-btn>
            </v-btn-toggle>
          </v-col>
          <v-col cols="3">
            <v-slider
              v-model="resolution"
              min="5" max="10"
              label="Risoluzione H3"
              thumb-label
              hide-details
            ></v-slider>
          </v-col>
          <v-col cols="2" class="text-caption">
            <template v-if="activeTab !== 2">
              <div v-if="selectedCell">
                Cella: <code>{{ selectedCell }}</code>
                <v-btn x-small text color="primary" @click="clearCell">rimuovi</v-btn>
              </div>
              <div v-else>Clicca sulla mappa per scegliere la cella di {{ isDeparture ? 'partenza' : 'destinazione' }}</div>
            </template>
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <v-tabs v-model="activeTab" background-color="primary" dark>
      <v-tab>Durata Media</v-tab>
      <v-tab>Utenti</v-tab>
      <v-tab>Tratte</v-tab>
    </v-tabs>

    <div style="height: 600px; width: 100%; position: relative;">
      <div v-if="!selectedCampaign" class="pa-4 text-center">
        Caricamento campagna in corso... (o selezionala dal menu a tendina)
      </div>

      <template v-else>
        <v-progress-linear v-if="loading" indeterminate absolute top style="z-index: 1001;"></v-progress-linear>
        <v-alert v-if="message" dense type="info" class="h3-message">{{ message }}</v-alert>
        <interactive-h3-map
          :geoData="geoJsonData"
          :valueKey="view.valueKey"
          :valueLabel="view.valueLabel"
          :formatValue="view.format"
          :selectedCell="activeTab !== 2 ? selectedCell : null"
          @map-click="handleMapClick"
        />
      </template>
    </div>
  </div>
</template>

<script>
import { latLngToCell } from 'h3-js';
import InteractiveH3Map from './InteractiveH3Map.vue';
import { h3Service } from '@/services/h3.services';
import { mapState, mapActions } from "vuex";

const formatMinutes = v => `${Math.round((Number(v) || 0) / 60)} min`;
const formatInt = v => String(Math.round(Number(v) || 0));

export default {
  components: { InteractiveH3Map },
  data() {
    return {
      activeTab: 0,
      selectedCampaign: null,
      resolution: 8,
      timeSlot: null,
      mode: null,
      isDeparture: true,
      selectedLatLng: null,
      geoJsonData: null,
      loading: false,
      message: null,
      requestId: 0,
      timeSlots: [
        { text: 'Tutte', value: null },
        { text: '05:00 - 09:59', value: '05-10' },
        { text: '10:00 - 14:59', value: '10-15' },
        { text: '15:00 - 19:59', value: '15-20' },
        { text: '20:00 - 04:59', value: '20-05' },
      ],
      modes: [
        { text: 'Tutti', value: null },
        { text: 'A piedi', value: 'walk' },
        { text: 'Bici', value: 'bike' },
        { text: 'Bus', value: 'bus' },
        { text: 'Treno', value: 'train' },
      ],
    }
  },
  computed: {
    ...mapState('account', ['user']),
    ...mapState('company', ['actualCompany']),
    ...mapState('campaign', ['allCampaigns']),

    campaignsList() {
      if (!this.allCampaigns || !this.allCampaigns.items) return [];
      return this.allCampaigns.items;
    },
    // cella H3 alla risoluzione corrente, calcolata dal punto cliccato
    selectedCell() {
      if (!this.selectedLatLng) return null;
      return latLngToCell(this.selectedLatLng.lat, this.selectedLatLng.lng, this.resolution);
    },
    // cosa mostrare sulla mappa: senza cella selezionata si mostrano le tratte, utili per orientarsi
    view() {
      if (this.activeTab === 0 && this.selectedCell) {
        return { valueKey: 'avg_duration', valueLabel: 'Durata media', format: formatMinutes };
      }
      if (this.activeTab === 1 && this.selectedCell) {
        return { valueKey: 'unique_users', valueLabel: 'Utenti unici', format: formatInt };
      }
      return { valueKey: 'tracks', valueLabel: 'Viaggi', format: formatInt };
    },
    // parametri che, se cambiano, richiedono di ricaricare i dati
    queryKey() {
      return [this.activeTab, this.selectedCampaign, this.resolution, this.timeSlot, this.mode,
        this.isDeparture, this.selectedCell].join('|');
    },
  },
  watch: {
    queryKey() { this.fetchData(); },
    selectedCampaign() { this.selectedLatLng = null; },
    campaignsList(newVal) {
      if (newVal && newVal.length > 0 && !this.selectedCampaign) {
        this.selectedCampaign = newVal[0].id;
      }
    }
  },
  methods: {
    ...mapActions('campaign', ['getAll']),

    async fetchData() {
      if (!this.selectedCampaign) return;
      const reqId = ++this.requestId;
      const opts = { timeSlot: this.timeSlot || undefined };
      this.loading = true;
      this.message = null;

      try {
        let data;
        if (this.activeTab === 0 && this.selectedCell) {
          data = await h3Service.getDurationMap(this.selectedCampaign, this.selectedCell, this.resolution, this.isDeparture, opts);
        } else if (this.activeTab === 1 && this.selectedCell) {
          data = await h3Service.getUserDepartureMap(this.selectedCampaign, this.selectedCell, this.resolution, this.isDeparture, opts);
        } else {
          data = await h3Service.getTripsMap(this.selectedCampaign, this.resolution,
            { ...opts, mode: this.activeTab === 2 ? (this.mode || undefined) : undefined });
        }
        if (reqId !== this.requestId) return; // risposta superata da una richiesta più recente
        this.geoJsonData = data;
        if (!data || !data.features || !data.features.length) {
          this.message = 'Nessun dato per i filtri selezionati.';
        }
      } catch (error) {
        if (reqId !== this.requestId) return;
        console.error("Errore fetch dati h3:", error);
        this.geoJsonData = null;
        this.message = 'Errore nel caricamento dei dati.';
      } finally {
        if (reqId === this.requestId) this.loading = false;
      }
    },
    handleMapClick(latlng) {
      if (this.activeTab === 2) return;
      this.selectedLatLng = latlng;
    },
    clearCell() {
      this.selectedLatLng = null;
    }
  },
  mounted() {
    if (this.actualCompany && this.actualCompany.item) {
      this.getAll(this.actualCompany.item.id);
    }

    if (this.campaignsList && this.campaignsList.length > 0 && !this.selectedCampaign) {
      this.selectedCampaign = this.campaignsList[0].id;
    }
  }
}
</script>

<style scoped>
.h3-message {
  position: absolute;
  top: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1001;
}
</style>
