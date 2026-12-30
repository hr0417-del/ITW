const fs = require('fs');
const path = require('path');

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function syncContent() {
  const rootDir = path.join(__dirname, '..');
  const contentDir = path.join(rootDir, 'content');
  const propertiesDir = path.join(contentDir, 'properties');

  const propFiles = fs.readdirSync(propertiesDir).filter(f => f.endsWith('.json'));
  const propObjects = propFiles
    .map(f => readJsonSafe(path.join(propertiesDir, f), {}))
    .filter(p => p.status !== 'archived')
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  const propertiesDb = {};
  const propertySlugs = [];

  for (const p of propObjects) {
    const slug = p.slug;
    propertySlugs.push(slug);

    // Read Pricing Plans
    const rawPricing = readJsonSafe(path.join(contentDir, 'pricing', `${slug}.json`), []);
    const activePricedPlans = rawPricing.filter(
      plan => plan.isActive !== false && plan.basePrice !== null && plan.basePrice !== undefined && !isNaN(Number(plan.basePrice))
    );

    // Read Rooms & attach verified specs + active pricing
    const rawRooms = readJsonSafe(path.join(contentDir, 'rooms', `${slug}.json`), []);
    const rooms = rawRooms.map(r => {
      const roomPlans = activePricedPlans
        .filter(plan => plan.roomId === r.id || plan.roomName === r.name)
        .map(plan => ({
          planType: plan.planType,
          planName: plan.planName,
          basePrice: Number(plan.basePrice),
          taxPercentage: Number(plan.taxPercentage ?? 18),
          pricingModel: plan.pricingModel || 'per_room'
        }));

      const lowestPlan = roomPlans.length > 0
        ? roomPlans.reduce((min, cur) => (cur.basePrice < min.basePrice ? cur : min), roomPlans[0])
        : null;

      return {
        name: r.name,
        occupancy: r.occupancyText || `${r.occupancyStandard || 2} Guests`,
        inclusions: r.inclusions || 'Organic Breakfast',
        img: r.image || p.heroImage,
        areaSqFt: r.areaSqFt || null,
        bedConfiguration: r.bedConfiguration || null,
        bathroomDetails: r.bathroomDetails || null,
        heatingCooling: r.heatingCooling || null,
        plans: roomPlans,
        startingPrice: lowestPlan ? lowestPlan.basePrice : null,
        startingPlanType: lowestPlan ? lowestPlan.planType : null,
        taxPercentage: lowestPlan ? lowestPlan.taxPercentage : null
      };
    });

    const lowestPropPrice = activePricedPlans.length > 0
      ? Math.min(...activePricedPlans.map(plan => Number(plan.basePrice)))
      : null;

    // Read Pillars from Experiences
    const pillars = {};
    const rawExp = readJsonSafe(path.join(contentDir, 'experiences', `${slug}.json`), []);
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

    // Read Reviews from Testimonials
    const rawTest = readJsonSafe(path.join(contentDir, 'testimonials', `${slug}.json`), []);
    const reviews = rawTest.map(t => ({
      guest: t.guestName,
      text: t.reviewText,
      rating: t.rating || '5/5'
    }));

    // Read Dining & Travel
    const dining = readJsonSafe(path.join(contentDir, 'dining', `${slug}.json`), null);
    const travel = readJsonSafe(path.join(contentDir, 'travel', `${slug}.json`), null);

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
      startingPrice: lowestPropPrice,
      amenities: p.amenities || [],
      experiences: p.experiences || [],
      nearby: p.nearbyAttractions || [],
      locationDesc: p.locationDescription || '',
      services: p.services || [],
      reviews,
      rooms,
      pillars,
      dining: dining ? {
        description: dining.description || '',
        mealPlansAvailable: dining.mealPlansAvailable || [],
        dietaryAccommodations: dining.dietaryAccommodations || []
      } : null,
      travel: travel ? {
        permitRequired: Boolean(travel.permitRequired),
        permitDetails: travel.permitDetails || null,
        vehicleAdvisory: travel.vehicleAdvisory || ''
      } : null
    };
  }

  const sitePolicies = readJsonSafe(path.join(contentDir, 'policies', 'policies.json'), []);
  const siteFaqs = readJsonSafe(path.join(contentDir, 'faqs', 'faqs.json'), []);
  const siteSettings = readJsonSafe(path.join(contentDir, 'website-settings.json'), {});

  // Preserve existing helper functions from properties-data.js
  const existingCode = fs.readFileSync(path.join(rootDir, 'properties-data.js'), 'utf8');
  const targetMark = 'export function calculateNights';
  const targetIndex = existingCode.indexOf(targetMark);
  const helpersCode = targetIndex !== -1 ? existingCode.substring(targetIndex).trim() : '';

  const newCode = `// ITW Single Source of Truth: Properties Database
// Compiled automatically from structured JSON in /content/
export const propertiesDb = ${JSON.stringify(propertiesDb, null, 2)};

export const propertySlugs = ${JSON.stringify(propertySlugs, null, 2)};

export const sitePolicies = ${JSON.stringify(sitePolicies, null, 2)};

export const siteFaqs = ${JSON.stringify(siteFaqs, null, 2)};

export const siteSettings = ${JSON.stringify(siteSettings, null, 2)};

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
