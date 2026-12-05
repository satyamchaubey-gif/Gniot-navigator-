# GNIOT Navigator — Unified Campus Explorer & 360° Virtual Tour Integration

**GNIOT Navigator** is a unified campus exploration and navigation platform for the **Greater Noida Institute of Technology (GNIOT)** campus (Plot No. 7, Knowledge Park II, Greater Noida, Uttar Pradesh 201310).

It integrates the official GNIOT 360-degree virtual tour experience directly with an interactive map, natural language campus search engine, verified location directory, turn-by-turn pedestrian directions, and an editable campus location database.

---

## 🌟 Key Features

### 1. Unified Campus Explorer
- **Interactive Campus Map**: Built with high-precision OpenStreetMap cartography, satellite imagery (Esri World Imagery), and dark mode. Displays verified GNIOT campus perimeter boundary polygon (derived from OpenStreetMap way `353605003`) and interactive category-coded markers.
- **Official 360° Virtual Tour Integration**: Embedded viewer hosting the official TourMkr experience (`https://tourmkr.com/F1P7AheSeA`), preserving original WebGL controls, Marzipano panoramic rotation, gyro controls, and hotspots.
- **Synchronized Map & Tour Exploration**: Selecting any location on the map or in the directory highlights its marker and displays synchronized in-tour navigation breadcrumbs (e.g. `Tour Menu > GIMS - PGDM > Podcast Room`).
- **Flexible View Modes**:
  - 🗺️ **Map View**: Full-screen interactive map with floating search and building drawer.
  - 🔲 **Split Explorer**: Side-by-side synchronized view combining the interactive map and the 360° tour viewer.
  - 🌐 **360° Tour View**: Immersive panoramic tour with navigation guidance.
- **Turn-by-Turn Campus Navigation**: Calculates realistic pedestrian walking paths along campus promenades and avenues, reporting exact distances in meters and estimated walking minutes.

### 2. Official 360° Virtual Tour Inspection & Embed
- **Official GNIOT Virtual Tour Page**: `https://www.gniotgroup.edu.in/virtual-tour/`
- **TourMkr Tour URL**: `https://tourmkr.com/F1P7AheSeA`
- **Embed Verification**: TourMkr headers confirm standard `access-control-allow-origin` and allow iframe embedding without `X-Frame-Options` blocking.
- **Fallback Protection**: Should any client browser policy restrict third-party iframes, an explicit, secure "Open Official Virtual Tour" fallback card is displayed with direct links, never violating CSP or browser restrictions.

### 3. Searchable Campus Directory (Initial 20 Locations + Verified Buildings)
All locations identified in the official tour are included as first-class searchable entries:
1. **Aerial View** (`Pano ID: 45200944`)
2. **Entrance** (`Pano ID: 45193503`)
3. **Exit Gate** (`Pano ID: 45193504`)
4. **Reception** (`Pano ID: 45193512`)
5. **Outreach Cell** (`Pano ID: 45193509`)
6. **Campus View** (`Pano ID: 45193505`)
7. **Educational Center** (`Pano ID: 45193522`)
8. **Board Room** (`Pano ID: 45193530`)
9. **Classroom** (`Pano ID: 45193540`)
10. **Shriram Library** (`Pano ID: 45193525`)
11. **Reading Room** (`Pano ID: 45193524`)
12. **AI Computer Lab** (`Pano ID: 45193541`)
13. **Moot Court** (`Pano ID: 45193543`)
14. **Seminar Hall** (`Pano ID: 45193528`)
15. **GIMS PGDM** (`Folder ID: 5024`)
16. **Main Entrance** (`Pano ID: 45193503`)
17. **PGDM Building** (`Pano ID: 45193511`)
18. **Podcast Room** (`Pano ID: 45193538`)
19. **Computer Lab** (`Pano ID: 45193533`)
20. **Music Room** (`Pano ID: 45193531`)
21. **Chemistry Lab** (`Pano ID: 47304049`)
22. **Hostel Complex** (`Pano ID: 47335730`, Triple & Double Sharing)
23. **Block-A** (Engineering & Governance)
24. **Block-B** (Academic Wing)
25. **Block-C** (Computing Sciences)
26. **Block-D** (Research & Innovation)
27. **GIPS Block** (Professional Studies)
28. **Campus Canteen & Cafeteria**
29. **Metro Station - Knowledge Park 2** (Aqua Line Transit Link)

### 4. Natural Language Search
Supports queries such as:
- *"Show me the library"* ➔ Resolves to Shriram Library & Reading Room
- *"Where is the AI Computer Lab?"* ➔ Resolves to AI Computer Lab (Block C, 3rd Floor)
- *"Explore the auditorium"* ➔ Resolves to Seminar Hall and Moot Court
- *"Show me the entrance"* ➔ Resolves to Main Entrance Gate & GIMS Entrance
- *"Find the PGDM building"* ➔ Resolves to GIMS PGDM Block
- *"Where can I read books?"* ➔ Resolves to Reading Room

### 5. Editable Campus Database & Strict Data Accuracy
- **Editable Database Modal**: Built-in administration dialog allowing campus administrators to add, edit, or remove locations, update verified GPS coordinates, floor levels, room numbers, and 360° tour scene identifiers.
- **Export to JSON**: One-click export to download `gniot_campus_locations.json`.
- **Strict Data Truth**: Does not invent fictitious room numbers or non-existent scene URLs.

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- npm (v9+)

### Installation
```bash
# Clone or navigate to the repository
cd aiswhariya

# Install dependencies
npm install

# Run development server
npm run dev
```

### Production Build & Preview
```bash
# Compile and build production bundle
npm run build

# Preview locally
npm run preview
```

---

## 📜 Attribution & Legal Compliance

- **360° Virtual Tour Content**: © GNIOT Group of Institutions. Hosted via TourMkr (`https://tourmkr.com/F1P7AheSeA`).
- **Official GNIOT Virtual Tour Webpage**: `https://www.gniotgroup.edu.in/virtual-tour/`
- **Map Cartography**: © OpenStreetMap contributors, CARTO, and Esri World Imagery.
