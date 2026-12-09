import test from "node:test";
import assert from "node:assert/strict";
import { HOLIDAY_YEARS, TIMETABLES } from "./data.js";
import { STOP_CHOICES, STOP_TIMETABLES } from "./stops-data.js";
import {
  getScheduleType,
  getUpcomingTrips,
  tripsForDate,
  tripsForStopsDate,
  makeTripDates,
} from "./logic.js";

test("un día laborable devuelve cinco próximas salidas ordenadas", () => {
  const now = new Date(2026, 8, 7, 9, 3, 0);
  const trips = getUpcomingTrips(now, "toMataro", 5);
  assert.equal(trips.length, 5);
  assert.ok(trips.every(t => t.departureDate >= now));
  for (let i = 1; i < trips.length; i++) {
    assert.ok(trips[i].departureDate >= trips[i - 1].departureDate);
  }
});

test("la Diada 11/09/2026 usa horario de festivo de verano", () => {
  const date = new Date(2026, 8, 11, 12, 0);
  assert.equal(getScheduleType(date), "summer");
});

test("domingo no incluye expediciones exclusivas de sábado laborable", () => {
  const date = new Date(2026, 8, 6);
  const trips = tripsForDate(date, "toGranollers");
  assert.equal(trips.some(t => t.saturdayOnly), false);
});

test("sábado laborable incluye la expedición marcada para sábado", () => {
  const date = new Date(2026, 8, 5);
  const trips = tripsForDate(date, "toGranollers");
  assert.equal(trips.some(t => t.saturdayOnly), true);
});

test("una llegada pasada medianoche queda en el día siguiente", () => {
  const date = new Date(2026, 8, 5);
  const { departureDate, arrivalDate } = makeTripDates(date, { departure: "23:50", arrival: "00:20" });
  assert.equal(arrivalDate.getDate(), departureDate.getDate() + 1);
});

test("todos los calendarios tienen ambos sentidos, horas válidas y salidas únicas", () => {
  const time = /^\d{2}:\d{2}$/;
  for (const calendar of ["weekday", "summer", "winter"]) {
    for (const direction of ["toMataro", "toGranollers"]) {
      const trips = TIMETABLES[calendar][direction];
      assert.ok(Array.isArray(trips));
      assert.ok(trips.length >= 8);
      assert.equal(new Set(trips.map(t => t.departure)).size, trips.length);
      for (const trip of trips) {
        assert.match(trip.departure, time);
        assert.match(trip.arrival, time);
      }
    }
  }
});

test("las paradas por defecto reproducen exactamente el horario anterior", () => {
  const dates = [
    new Date(2026, 8, 7, 12, 0),  // laborable
    new Date(2026, 8, 6, 12, 0),  // festivo/verano
    new Date(2026, 0, 11, 12, 0), // festivo/invierno
  ];

  for (const date of dates) {
    for (const direction of ["toMataro", "toGranollers"]) {
      const cfg = STOP_CHOICES[direction];
      const legacy = tripsForDate(date, direction).map(t => [t.departure, t.arrival]);
      const byStops = tripsForStopsDate(
        date,
        direction,
        cfg.defaultOrigin,
        cfg.defaultDestination,
      ).map(t => [t.departure, t.arrival]);
      assert.deepEqual(byStops, legacy);
    }
  }
});

test("seleccionar otra parada cambia la hora de paso usando la misma expedición", () => {
  const date = new Date(2026, 8, 7, 12, 0);
  const trips = tripsForStopsDate(date, "toMataro", "9458", "3314");
  assert.equal(trips[0].departure, "06:00");
  assert.equal(trips[0].arrival, "06:35");
});

test("las horas de cada fila de paradas avanzan en orden y sin saltos imposibles", () => {
  for (const calendar of ["weekday", "summer", "winter"]) {
    for (const direction of ["toMataro", "toGranollers"]) {
      for (const row of STOP_TIMETABLES[calendar][direction]) {
        let previous = null;
        for (const value of row.times) {
          if (!value) continue;
          const [hour, minute] = value.split(":").map(Number);
          let current = hour * 60 + minute;
          if (previous !== null && current < previous) current += 1440;
          if (previous !== null) {
            assert.ok(current >= previous, `${calendar}/${direction}: ${row.times.join(" → ")}`);
            assert.ok(current - previous <= 90, `${calendar}/${direction}: salto imposible ${row.times.join(" → ")}`);
          }
          previous = current;
        }
      }
    }
  }
});

test("Año Nuevo y Reyes de 2027 tienen horario festivo; el 7 de enero es laborable", () => {
  assert.ok(HOLIDAY_YEARS.has(2027));
  for (const day of [1, 6]) {
    assert.equal(getScheduleType(new Date(2027, 0, day, 12)), "winter");
  }
  assert.equal(getScheduleType(new Date(2027, 0, 7, 12)), "weekday");
});

test("el Primero de Mayo de 2027 no incluye expediciones exclusivas de sábado", () => {
  for (const direction of ["toMataro", "toGranollers"]) {
    const { defaultOrigin, defaultDestination } = STOP_CHOICES[direction];
    for (const [day, expected] of [[1, false], [8, true]]) {
      const date = new Date(2027, 4, day, 12);
      assert.equal(tripsForDate(date, direction).some(t => t.saturdayOnly), expected);
      assert.equal(tripsForStopsDate(date, direction, defaultOrigin, defaultDestination)
        .some(t => t.saturdayOnly), expected);
    }
  }
});

test("se mantienen la cobertura y el horario de Navidad de 2026", () => {
  assert.ok(HOLIDAY_YEARS.has(2026));
  assert.equal(getScheduleType(new Date(2026, 11, 25, 12)), "winter");
});
