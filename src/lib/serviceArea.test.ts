// @ts-ignore
import { expect, test } from "bun:test";
import { getCompanyServiceAreasOrDefault } from "./serviceArea";

test("representative defaults use every explicitly selected company service area", () => {
  expect(
    getCompanyServiceAreasOrDefault({
      service_areas: ["Washington, DC", "Outer Banks, NC"],
      state: "NC",
    })
  ).toEqual(["Washington, DC", "Outer Banks, NC"]);
});

test("representative defaults infer Outer Banks from the company address", () => {
  expect(
    getCompanyServiceAreasOrDefault({
      service_areas: [],
      state: "NC",
      city: "Nags Head",
    })
  ).toEqual(["Outer Banks, NC"]);
});

test("representative defaults fall back to Washington DC instead of staying blank", () => {
  expect(
    getCompanyServiceAreasOrDefault({
      service_areas: [],
      state: "VA",
      city: "Alexandria",
    })
  ).toEqual(["Washington, DC"]);
});
