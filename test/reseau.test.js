const test = require("node:test");
const assert = require("node:assert/strict");
const { adressesLocales } = require("../src/reseau");
const ip = (address, extra = {}) => ({ address, family: "IPv4", internal: false, ...extra });

test("le Wi-Fi d'abord ; ni boucle locale, ni adresse sans réseau, ni carte virtuelle", () => {
  assert.deepEqual(adressesLocales({
    lo0: [ip("127.0.0.1", { internal: true })],
    "vEthernet (WSL)": [ip("172.20.0.1")],
    utun3: [ip("10.8.0.2")],
    Ethernet: [ip("10.0.0.5")],
    "Wi-Fi": [{ address: "fe80::1", family: "IPv6", internal: false }, ip("192.168.1.20")],
    en5: [ip("169.254.3.4")],
  }), ["192.168.1.20", "10.0.0.5"]);
});
test("aucun réseau : liste vide", () => assert.deepEqual(adressesLocales({}), []));
