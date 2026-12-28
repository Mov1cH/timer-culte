// Adresses de cet ordinateur que le téléphone peut joindre, la plus probable d'abord.
const VIRTUELLE = /^(utun|bridge|awdl|llw|docker|veth|vmnet|tap|tun|ipsec|ppp)|vethernet|virtual|vmware|vpn|hyper-v|loopback/i;
const rang = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);

function adressesLocales(interfaces) {
  return Object.entries(interfaces)
    .filter(([nom]) => !VIRTUELLE.test(nom))
    .flatMap(([, liste]) => liste)
    .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
    .map((a) => a.address)
    .sort((a, b) => rang(a) - rang(b));
}

module.exports = { adressesLocales };
