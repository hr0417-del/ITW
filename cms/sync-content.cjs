const fs = require('fs');
const path = require('path');

function syncContent() {
  const rootDir = path.join(__dirname, '..');
  const contentDir = path.join(rootDir, 'content');
  const propertiesDir = path.join(contentDir, 'properties');

  const propFiles = fs.readdirSync(propertiesDir).filter(f => f.endsWith('.json'));

  const propertiesDb = {};
  const propertySlugs = [];

  // Sort files by sortOrder
  const propObjects = propFiles.map(f => {
    return JSON.parse(fs.readFileSync(path.join(propertiesDir, f), 'utf8'));
  }).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  for (const p of propObjects) {
    const slug = p.slug;
    propertySlugs.push(slug);

    // Read Rooms
    let rooms = [];
    const roomsFile = path.join(contentDir, 'rooms', `${slug}.json`);
    if (fs.existsSync(roomsFile)) {
      const rawRooms = JSON.parse(fs.readFileSync(roomsFile, 'utf8'));
      rooms = rawRooms.map(r => ({
        name: r.name,
        occupancy: r.occupancyText || `${r.occupancyStandard || 2} Guests`,
        inclusions: r.inclusions || 'Organic Breakfast',
        img: r.image || p.heroImage
      }));
    }

    // Read Pillars from Experiences
    const pillars = {};
    const expFile = path.join(contentDir, 'experiences', `${slug}.json`);
    if (fs.existsSync(expFile)) {
      const rawExp = JSON.parse(fs.readFileSync(expFile, 'utf8'));
      rawExp.forEach(e => {
        if (['stay', 'explore', 'learn', 'celebrate'].includes(e.pillar)) {
          pillars[e.pillar] = {
            title: e.title,
            description: e.description,
            image: e.image || p.heroImage,
            verified: Boolean(e.isVerified)
          };
        }
      });
    }

    // Read Reviews from Testimonials
    let reviews = [];
    const testFile = path.join(contentDir, 'testimonials', `${slug}.json`);
    if (fs.existsSync(testFile)) {
      const rawTest = JSON.parse(fs.readFileSync(testFile, 'utf8'));
      reviews = rawTest.map(t => ({
        guest: t.guestName,
        text: t.reviewText,
        rating: t.rating || '5/5'
      }));
    }

    propertiesDb[slug] = {
      name: p.name,
      dest: p.destination,
      loc: p.location,
      cat: p.category,
      lat: p.coordinates?.latitude || null,
      lon: p.coordinates?.longitude || null,
      img: p.heroImage,
      gallery: p.gallery || [],
      quote: p.quote || '',
      about: p.about || '',
      amenities: p.amenities || [],
      experiences: p.experiences || [],
      nearby: p.nearbyAttractions || [],
      locationDesc: p.locationDescription || '',
      services: p.services || [],
      reviews: reviews,
      rooms: rooms,
      pillars: pillars
    };
  }

  // Preserve existing helper functions from properties-data.js
  const existingCode = fs.readFileSync(path.join(rootDir, 'properties-data.js'), 'utf8');
  const targetMark = 'export function calculateNights';
  const targetIndex = existingCode.indexOf(targetMark);
  const helpersCode = targetIndex !== -1 ? existingCode.substring(targetIndex) : '';

  const newCode = `// ITW Single Source of Truth: Properties Database
// Compiled automatically from structured JSON in /content/
export const propertiesDb = ${JSON.stringify(propertiesDb, null, 2)};

export const propertySlugs = ${JSON.stringify(propertySlugs, null, 2)};

export function getProperty(slug) {
  return propertiesDb[slug] || null;
}

${helpersCode}
`;

  fs.writeFileSync(path.join(rootDir, 'properties-data.js'), newCode, 'utf8');
  console.log(`[ITW CMS] Synchronized ${propertySlugs.length} properties from /content/ to properties-data.js`);
}

module.exports = { syncContent };

if (require.main === module) {
  syncContent();
}
