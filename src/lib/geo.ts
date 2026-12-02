/**
 * City → lat/lng lookup (Natural Earth projection input) + area normalization.
 * Areas come from Customer.territory (preferred) or Customer.city.
 * Unknown cities return null coords — they still appear in rankings, just without a map pin.
 */

const RAW: Record<string, [number, number]> = {
  // Gujarat
  vadodara: [22.3069, 73.1812], baroda: [22.3069, 73.1812],
  ahmedabad: [23.0225, 72.5714],
  surat: [21.1702, 72.8311],
  rajkot: [22.3039, 70.8022],
  gandhinagar: [23.2156, 72.6369],
  bhavnagar: [21.7645, 72.1519],
  jamnagar: [22.4707, 70.0577],
  anand: [22.5645, 72.9289],
  nadiad: [22.6939, 72.8617],
  bharuch: [21.7051, 72.9959],
  ankleshwar: [21.6264, 73.0033],
  dahej: [21.7017, 72.5667],
  mehsana: [23.588, 72.3693],
  morbi: [22.8173, 70.8376],
  vapi: [20.3893, 72.9106],
  navsari: [20.9467, 72.952],
  "valsad": [20.5992, 72.9342],
  // Major Indian metros & cities
  mumbai: [19.076, 72.8777], bombay: [19.076, 72.8777],
  delhi: [28.6139, 77.209], "new delhi": [28.6139, 77.209],
  gurgaon: [28.4595, 77.0266], gurugram: [28.4595, 77.0266],
  noida: [28.5355, 77.391], faridabad: [28.4089, 77.3178],
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946],
  hyderabad: [17.385, 78.4867],
  chennai: [13.0827, 80.2707], madras: [13.0827, 80.2707],
  kolkata: [22.5726, 88.3639], calcutta: [22.5726, 88.3639],
  pune: [18.5204, 73.8567], poona: [18.5204, 73.8567],
  ahmednagar: [19.0952, 74.748],
  jaipur: [26.9124, 75.7873],
  lucknow: [26.8467, 80.9462],
  kanpur: [26.4499, 80.3319],
  nagpur: [21.1458, 79.0882],
  indore: [22.7196, 75.8577],
  bhopal: [23.2599, 77.4126],
  patna: [25.5941, 85.1376],
  coimbatore: [11.0168, 76.9558],
  kochi: [9.9312, 76.2673], cochin: [9.9312, 76.2673],
  thiruvananthapuram: [8.5241, 76.9366], trivandrum: [8.5241, 76.9366],
  vijayawada: [16.5062, 80.648],
  visakhapatnam: [17.6868, 83.2185], vizag: [17.6868, 83.2185],
  madurai: [9.9252, 78.1198],
  "tiruchirappalli": [10.7905, 78.7047], trichy: [10.7905, 78.7047],
  ludhiana: [30.901, 75.8573],
  amritsar: [31.634, 74.8723],
  chandigarh: [30.7333, 76.7794],
  dehradun: [30.3165, 78.0322],
  "greater noida": [28.4744, 77.504],
  agra: [27.1767, 78.0081],
  varanasi: [25.3176, 82.9739], benares: [25.3176, 82.9739],
  prayagraj: [25.4358, 81.8463], allahabad: [25.4358, 81.8463],
  ranchi: [23.3441, 85.3096],
  bhubaneswar: [20.2961, 85.8245],
  "panaji": [15.4909, 73.8278], goa: [15.4909, 73.8278],
  nashik: [19.9975, 73.7898],
  "aurangabad": [19.8762, 75.3433],
  "solapur": [17.6599, 75.9064],
  "kolhapur": [16.705, 74.2433],
  "jammu": [32.7266, 74.857],
  "srinagar": [34.0837, 74.7973],
  "ghaziabad": [28.6692, 77.4538],
  "meerut": [28.9845, 77.7064],
  mysuru: [12.2958, 76.6394], mysore: [12.2958, 76.6394],
  "mangaluru": [12.9141, 74.856], mangalore: [12.9141, 74.856],
  "hubballi": [15.3647, 75.124], hubli: [15.3647, 75.124],
  "belagavi": [15.8497, 74.4977], belgaum: [15.8497, 74.4977],
  "raipur": [21.2514, 81.6296],
  "guwahati": [26.1445, 91.7362],
  "shimla": [31.1048, 77.1734],
  "udaipur": [24.5854, 73.7125],
  "jodhpur": [26.2389, 73.0243],
  "amravati": [20.9374, 77.7796],
  "margao": [15.2832, 73.9862],
  // Neighbouring markets (occasional exports)
  dubai: [25.2048, 55.2708],
  "abu dhabi": [24.4539, 54.3773],
  singapore: [1.3521, 103.8198],
  "kuala lumpur": [3.139, 101.6869],
  "doha": [25.2854, 51.531],
  "riyadh": [24.7136, 46.6753],
  "muscat": [23.588, 58.4059],
  "london": [51.5072, -0.1276],
  "new york": [40.7128, -74.006],
  "toronto": [43.6532, -79.3832],
  "sydney": [-33.8688, 151.2093],
};

/** Lowercase, collapse punctuation/spaces for lookup. */
export function normalizeCity(raw: string | null | undefined): string {
  return (raw || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Title-case helper for area display names. */
export function displayArea(raw: string | null | undefined): string {
  const t = (raw || "").trim();
  if (!t) return "Unassigned";
  return t
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\s+/g, " ");
}

export function areaKey(customer: { territory?: string | null; city?: string | null }): string {
  return normalizeCity(customer.territory) || normalizeCity(customer.city) || "unassigned";
}

export function cityCoords(raw: string | null | undefined): [number, number] | null {
  const key = normalizeCity(raw);
  if (!key) return null;
  return RAW[key] ?? null;
}
