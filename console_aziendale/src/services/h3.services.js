import axios from "axios";

const BASE_URL = process.env.VUE_APP_BASE_URL;

export const h3Service = {
  getDurationMap,
  getUserDepartureMap,
  getTripsMap
};

// Parametri allineati a H3Resource (backend): campaignId, h3Cell, h3Res, timeSlot, groupId, isDeparture, mode
function get(api, params) {
  return axios.get(`${BASE_URL}${api}`, { params }).then(res => res.data);
}

function getDurationMap(campaignId, h3Cell, h3Res, isDeparture, { timeSlot, groupId } = {}) {
  return get(process.env.VUE_APP_H3_AVG_DURATION_API, { campaignId, h3Cell, h3Res, isDeparture, timeSlot, groupId });
}

function getUserDepartureMap(campaignId, h3Cell, h3Res, isDeparture, { timeSlot, groupId } = {}) {
  return get(process.env.VUE_APP_H3_USER_DEPARTURE_API, { campaignId, h3Cell, h3Res, isDeparture, timeSlot, groupId });
}

function getTripsMap(campaignId, h3Res, { timeSlot, groupId, mode } = {}) {
  return get(process.env.VUE_APP_H3_TRIPS_API, { campaignId, h3Res, timeSlot, groupId, mode });
}
