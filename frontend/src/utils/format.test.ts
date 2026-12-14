import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { episodeCode, frDate, hours, monthYear, relativeDay } from "./format";

describe("episodeCode", () => {
  it("complète saison et numéro sur deux chiffres", () => {
    expect(episodeCode(2, 5)).toBe("S02E05");
    expect(episodeCode(12, 105)).toBe("S12E105");
    expect(episodeCode(0, 1)).toBe("S00E01");
  });
});

describe("frDate", () => {
  it("écrit la date en français, sans décalage de fuseau", () => {
    expect(frDate("2026-07-25")).toBe("sam. 25 juil. 2026");
  });

  it("rend la chaîne telle quelle si elle n'est pas une date", () => {
    expect(frDate("bientôt")).toBe("bientôt");
  });
});

describe("relativeDay", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-20T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("compte en jours écoulés", () => {
    expect(relativeDay("2026-08-20T09:00:00")).toBe("aujourd'hui");
    expect(relativeDay("2026-08-19T10:00:00")).toBe("hier");
    expect(relativeDay("2026-08-17T10:00:00")).toBe("il y a 3 j");
  });

  it("affiche la date au-delà d'une semaine", () => {
    expect(relativeDay("2026-08-01T10:00:00")).toBe("1 août");
  });

  it("renvoie une chaîne vide sans date ou avec une date invalide", () => {
    expect(relativeDay(null)).toBe("");
    expect(relativeDay("n'importe quoi")).toBe("");
  });
});

describe("monthYear", () => {
  it("donne le mois et l'année courte", () => {
    expect(monthYear("2026-08-19T21:03:00")).toBe("août 26");
    expect(monthYear(null)).toBe("");
  });
});

describe("hours", () => {
  it("garde les minutes sous une heure", () => {
    expect(hours(45)).toBe("45 min");
  });

  it("arrondit à l'heure au-delà", () => {
    expect(hours(2280)).toBe("38 h");
    expect(hours(89)).toBe("1 h");
  });

  it("sépare les milliers à la française", () => {
    expect(hours(60 * 12345)).toMatch(/^12\s345 h$/);
  });
});
