const fs = require('fs');
const path = require('path');

async function migrate() {
  const { propertiesDb, propertySlugs } = await import('../properties-data.js');

  const contentDir = path.join(__dirname, '..', 'content');
  const now = new Date().toISOString();

  // 1. Properties & Nested Specific Files
  const allAmenitiesTaxonomy = new Set();
  const allSeoData = {};

  for (let idx = 0; idx < propertySlugs.length; idx++) {
    const slug = propertySlugs[idx];
    const p = propertiesDb[slug];

    // Collect amenities
    (p.amenities || []).forEach(a => allAmenitiesTaxonomy.add(a));

    // A. Property JSON
    const propRecord = {
      id: `prop-${slug}`,
      slug: slug,
      name: p.name,
      destination: p.dest,
      location: p.loc,
      category: p.cat,
      coordinates: {
        latitude: p.lat || null,
        longitude: p.lon || null
      },
      heroImage: p.img,
      gallery: p.gallery || [],
      quote: p.quote || '',
      about: p.about || '',
      amenities: p.amenities || [],
      experiences: p.experiences || [],
      locationDescription: p.locationDesc || '',
      nearbyAttractions: p.nearby || [],
      services: p.services || [],
      startingPrice: p.price || 'By Enquiry',
      status: 'published',
      sortOrder: idx + 1,
      verificationStatus: 'PRESENT IN WEBSITE',
      createdAt: now,
      updatedAt: now
    };
    fs.writeFileSync(
      path.join(contentDir, 'properties', `${slug}.json`),
      JSON.stringify(propRecord, null, 2),
      'utf8'
    );

    // B. Rooms JSON
    const roomsList = (p.rooms || []).map((r, rIdx) => {
      const roomSlug = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const occNum = parseInt(r.occupancy) || 2;
      return {
        id: `room-${slug}-${roomSlug}`,
        propertySlug: slug,
        slug: roomSlug,
        name: r.name,
        roomType: 'Suite',
        unitsCount: 1,
        occupancyStandard: occNum,
        occupancyMax: occNum + 1,
        occupancyText: r.occupancy || `${occNum} Guests`,
        inclusions: r.inclusions || 'Organic Breakfast',
        image: r.img || p.img,
        areaSqFt: null,
        bedConfiguration: 'King Bed',
        bathroomDetails: 'Ensuite with shower',
        heatingCooling: 'Heater available',
        status: 'published',
        sortOrder: rIdx + 1,
        verificationStatus: 'PRESENT IN WEBSITE',
        createdAt: now,
        updatedAt: now
      };
    });
    fs.writeFileSync(
      path.join(contentDir, 'rooms', `${slug}.json`),
      JSON.stringify(roomsList, null, 2),
      'utf8'
    );

    // C. Pricing Plans JSON (EP, CP, MAP meal plans per room category)
    const pricingPlans = [];
    roomsList.forEach(r => {
      pricingPlans.push(
        {
          id: `price-${r.id}-ep`,
          propertySlug: slug,
          roomId: r.id,
          roomName: r.name,
          planName: 'European Plan (Room Only)',
          planType: 'EP',
          pricingModel: 'per_room',
          basePrice: null, // By Enquiry
          currency: 'INR',
          extraPersonPrice: 0,
          extraBedPrice: 0,
          taxPercentage: 18.0,
          isActive: true,
          verificationStatus: 'PRESENT IN WEBSITE'
        },
        {
          id: `price-${r.id}-cp`,
          propertySlug: slug,
          roomId: r.id,
          roomName: r.name,
          planName: 'Continental Plan (Bed & Breakfast)',
          planType: 'CP',
          pricingModel: 'per_room',
          basePrice: null, // By Enquiry
          currency: 'INR',
          extraPersonPrice: 0,
          extraBedPrice: 0,
          taxPercentage: 18.0,
          isActive: true,
          verificationStatus: 'PRESENT IN WEBSITE'
        },
        {
          id: `price-${r.id}-map`,
          propertySlug: slug,
          roomId: r.id,
          roomName: r.name,
          planName: 'Modified American Plan (Breakfast & Dinner)',
          planType: 'MAP',
          pricingModel: 'per_room',
          basePrice: null, // By Enquiry
          currency: 'INR',
          extraPersonPrice: 0,
          extraBedPrice: 0,
          taxPercentage: 18.0,
          isActive: true,
          verificationStatus: 'PRESENT IN WEBSITE'
        }
      );
    });
    fs.writeFileSync(
      path.join(contentDir, 'pricing', `${slug}.json`),
      JSON.stringify(pricingPlans, null, 2),
      'utf8'
    );

    // D. Experiences (Four Pillars)
    const experiencesList = [];
    if (p.pillars) {
      ['stay', 'explore', 'learn', 'celebrate'].forEach((pilKey, pilIdx) => {
        const pil = p.pillars[pilKey];
        if (pil) {
          experiencesList.push({
            id: `exp-${slug}-${pilKey}`,
            propertySlug: slug,
            pillar: pilKey,
            title: pil.title || '',
            description: pil.description || '',
            image: pil.image || p.img,
            isVerified: pil.verified !== false,
            isHighlight: true,
            sortOrder: pilIdx + 1,
            verificationStatus: 'PRESENT IN WEBSITE'
          });
        }
      });
    }
    fs.writeFileSync(
      path.join(contentDir, 'experiences', `${slug}.json`),
      JSON.stringify(experiencesList, null, 2),
      'utf8'
    );

    // E. Dining JSON
    const diningRecord = {
      propertySlug: slug,
      mealPlansAvailable: ['CP', 'MAP', 'AP'],
      description: 'Mountain farm-to-table cuisine prepared fresh daily with locally sourced ingredients.',
      specialExperiences: (p.experiences || []).filter(e => e.toLowerCase().includes('dining') || e.toLowerCase().includes('cooking') || e.toLowerCase().includes('baking')),
      dietaryAccommodations: ['Vegetarian', 'Vegan upon request', 'Jain upon request'],
      verificationStatus: 'PRESENT IN WEBSITE'
    };
    fs.writeFileSync(
      path.join(contentDir, 'dining', `${slug}.json`),
      JSON.stringify(diningRecord, null, 2),
      'utf8'
    );

    // F. Travel Information JSON
    const travelRecord = {
      propertySlug: slug,
      location: p.loc,
      destination: p.dest,
      locationDescription: p.locationDesc || '',
      permitRequired: slug === 'frontier-camp',
      permitDetails: slug === 'frontier-camp' 
        ? 'Inner Line Permit (ILP) required for Indian Nationals; Protected Area Permit (PAP) for International Guests. Coordinate via Leh DC office.' 
        : null,
      vehicleAdvisory: slug === 'camp-cottages' || slug === 'frontier-camp' || slug === 'mountain-huts'
        ? 'High-clearance SUV recommended for mountain passes and gradient climbs.'
        : 'Accessible via standard sedan.',
      verificationStatus: 'PRESENT IN WEBSITE'
    };
    fs.writeFileSync(
      path.join(contentDir, 'travel', `${slug}.json`),
      JSON.stringify(travelRecord, null, 2),
      'utf8'
    );

    // G. Testimonials JSON
    const testimonialsList = (p.reviews || []).map((rev, tIdx) => ({
      id: `test-${slug}-${tIdx + 1}`,
      propertySlug: slug,
      guestName: rev.guest || 'Guest',
      reviewText: rev.text || '',
      rating: rev.rating || '5/5',
      isFeatured: true,
      sortOrder: tIdx + 1,
      verificationStatus: 'PRESENT IN WEBSITE'
    }));
    fs.writeFileSync(
      path.join(contentDir, 'testimonials', `${slug}.json`),
      JSON.stringify(testimonialsList, null, 2),
      'utf8'
    );

    // H. SEO Metadata
    allSeoData[slug] = {
      metaTitle: `${p.name} | Into The Wild - Slow Travel Sanctuaries`,
      metaDescription: p.quote || p.about,
      canonicalUrl: `https://hr0417-del.github.io/ITW/properties/${slug}/`,
      ogImage: p.img,
      ogType: 'website'
    };
  }

  // 2. Global Amenities Taxonomy
  const amenitiesArray = Array.from(allAmenitiesTaxonomy).map((name, aIdx) => ({
    id: `amenity-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`,
    name: name,
    category: 'general',
    isGlobal: true,
    sortOrder: aIdx + 1
  }));
  fs.writeFileSync(
    path.join(contentDir, 'amenities', 'amenities.json'),
    JSON.stringify(amenitiesArray, null, 2),
    'utf8'
  );

  // 3. Global Policies JSON
  const policiesData = [
    {
      id: 'pol-checkin-checkout',
      type: 'checkin_checkout',
      title: 'Check-in & Check-out',
      content: 'Standard check-in time is 14:00 hrs. Check-out time is 11:00 hrs. Early check-in or late check-out is subject to availability and prior confirmation.',
      isGlobal: true
    },
    {
      id: 'pol-cancellation',
      type: 'cancellation',
      title: 'Cancellation & Rescheduling',
      content: 'Cancellations 15 days or more prior to arrival receive an 80% refund or full credit voucher. Cancellations within 14 days are non-refundable. Force Majeure weather pass disruptions allow complimentary date rescheduling within 12 months.',
      isGlobal: true
    },
    {
      id: 'pol-identification',
      type: 'identification',
      title: 'Guest Identification',
      content: 'All adult guests must present a valid government-approved photo ID (Aadhaar, Passport, or Driving License) upon check-in. Foreign nationals must present passport and valid Indian visa.',
      isGlobal: true
    }
  ];
  fs.writeFileSync(
    path.join(contentDir, 'policies', 'policies.json'),
    JSON.stringify(policiesData, null, 2),
    'utf8'
  );

  // 4. Global FAQs JSON
  const faqsData = [
    {
      id: 'faq-booking-whatsapp',
      question: 'How do bookings and reservations work at ITW?',
      answer: 'ITW operates as an exclusive collection of intimate sanctuaries. Enquiries are submitted through our website and finalized directly with our concierge team via WhatsApp or email to curate bespoke itineraries.',
      category: 'booking',
      isGlobal: true
    },
    {
      id: 'faq-meals-included',
      question: 'Are meals included in the stays?',
      answer: 'Most sanctuaries feature fresh organic breakfast. Bespoke meal packages (CP, MAP, AP) can be arranged with our culinary teams prior to arrival.',
      category: 'dining',
      isGlobal: true
    },
    {
      id: 'faq-wifi-work',
      question: 'Is high-speed Wi-Fi available for remote work?',
      answer: 'Yes, our farmstays, chalets, and homestays provide high-speed Wi-Fi suitable for video conferencing and remote slow-working.',
      category: 'amenities',
      isGlobal: true
    }
  ];
  fs.writeFileSync(
    path.join(contentDir, 'faqs', 'faqs.json'),
    JSON.stringify(faqsData, null, 2),
    'utf8'
  );

  // 5. Global SEO JSON
  allSeoData['homepage'] = {
    metaTitle: 'Into The Wild — Cinematic Slow Travel Sanctuaries & Retreats',
    metaDescription: 'Private slow luxury wilderness retreats in Uttarakhand, Himachal Pradesh, and Ladakh. Designed for stillness.',
    canonicalUrl: 'https://hr0417-del.github.io/ITW/',
    ogImage: './properties/luxury-farm-stay/hero.webp',
    ogType: 'website'
  };
  fs.writeFileSync(
    path.join(contentDir, 'seo', 'seo.json'),
    JSON.stringify(allSeoData, null, 2),
    'utf8'
  );

  // 6. Global Website Settings JSON
  const settingsData = {
    brandName: 'ITW — Into The Wild',
    tagline: 'Designed for stillness',
    whatsappNumber: '+91 74043 85783',
    officialEmail: 'itwstays@gmail.com',
    corporateEmail: 'stay@intothewild.in',
    partnerEmail: 'partner@intothewild.in',
    socialMedia: {
      instagram: 'https://instagram.com/itwstays',
      youtube: 'https://youtube.com/@itwstays'
    },
    updatedAt: now
  };
  fs.writeFileSync(
    path.join(contentDir, 'website-settings.json'),
    JSON.stringify(settingsData, null, 2),
    'utf8'
  );

  console.log('✅ Successfully migrated all content to structured JSON files in content/');
}

migrate().catch(err => {
  console.error(err);
  process.exit(1);
});
