# Haversine Formula

Instead of simple flat-plane grid math, Matcha uses the **Haversine formula** to calculate the actual curved distance between two users across the globe.

- **Spherical Model**
  - treats the Earth as a sphere with a standard radius ($R = 6371\text{ km}$).
- **Proximity & Privacy**
  - powers the discovery feed filtering (`maxDistance`) while protecting user privacy.
  - exact coordinates are kept secret and only shown to the profile owner, while other users just see the calculated distance in kilometers.
- **Who uses it?**
    - Uber, Lyft, Google Maps, Tinder, Bumble, Strava, PokemonGo...

---

## Flow

```mermaid
graph TD
    A[Start: Get userA and userB Lat/Lng] --> B[Convert Latitude & Longitude differences to radians]
    B --> C[Convert absolute Latitudes to radians]
    C --> D[Compute Haversine 'a' component using sin, pow & cos]
    D --> E[Compute angular distance 'c' using asin & sqrt]
    E --> F[Multiply 'c' by Earth Radius: 6,371 km and return distance between userA and userB]

```

---

## The Haversine Formula (Step-by-Step)

Given two points on Earth with coordinates $(\text{lat}_1, \text{lon}_1)$ and $(\text{lat}_2, \text{lon}_2)$ for **userA** and **userB**, the distance $d$ is calculated through the following steps:

### 1. Convert Degrees to Radians

Trigonometric calculations require angles to be expressed in **radians** rather than degrees by multiplying by $\pi / 180$:

$$\Delta\text{lat} = (\text{lat}_2 - \text{lat}_1) \times \frac{\pi}{180}$$

$$\Delta\text{lon} = (\text{lon}_2 - \text{lon}_1) \times \frac{\pi}{180}$$

$$\text{lat}_1\text{Rad} = \text{lat}_1 \times \frac{\pi}{180}, \quad \text{lat}_2\text{Rad} = \text{lat}_2 \times \frac{\pi}{180}$$

### 2. Compute the Haversine Component ($a$)

Using **`Math.sin`**, **`Math.pow`**, and **`Math.cos`**, the intermediate value $a$ is computed to represent the square of half the chord length between the points:

$$a = \text{Math.pow}(\text{Math.sin}\left(\frac{\Delta\text{lat}}{2}\right), 2) + \text{Math.pow}(\text{Math.sin}\left(\frac{\Delta\text{lon}}{2}\right), 2) \times \text{Math.cos}(\text{lat}_1\text{Rad}) \times \text{Math.cos}(\text{lat}_2\text{Rad})$$

### 3. Compute the Angular Distance ($c$)

Using **`Math.sqrt`** and **`Math.asin`**, the central angle $c$ is derived from the arcsine of the square root of $a$:

$$c = 2 \times \text{Math.asin}\left(\text{Math.sqrt}(a)\right)$$

### 4. Final Distance Calculation

Multiply the angular distance by Earth's radius ($R = 6371\text{ km}$):

$$\text{Distance (km)} = R \times c$$
---

## Code Implementation (`distance.util.ts`)

```typescript
// TypeScript implementation of GeekforGeek JavaScript's formula
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180.0;
  const dLon = ((lon2 - lon1) * Math.PI) / 180.0;

  const lat1Rad = (lat1 * Math.PI) / 180.0;
  const lat2Rad = (lat2 * Math.PI) / 180.0;

  const a =
    Math.pow(Math.sin(dLat / 2), 2) +
    Math.pow(Math.sin(dLon / 2), 2) *
      Math.cos(lat1Rad) *
      Math.cos(lat2Rad);

  const R = 6371;
  const c = 2 * Math.asin(Math.sqrt(a));

  return R * c;
}

```

---

## References

1. [Haversine Formula to Find Distance Between Two Points on a Sphere (GeeksforGeeks)](https://www.geeksforgeeks.org/dsa/haversine-formula-to-find-distance-between-two-points-on-a-sphere/)
2. [Calculate distance, bearing and more between Latitude/Longitude points (Movable Type Scripts)](https://www.movable-type.co.uk/scripts/latlong.html)
3. [Haversine formula (Wikipedia)](https://en.wikipedia.org/wiki/Haversine_formula)
