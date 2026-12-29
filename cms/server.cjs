const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync, execFileSync } = require('child_process');
const { syncContent } = require('./sync-content.cjs');

const PORT = 4174;
const HOST = '127.0.0.1'; // Strictly localhost only
const ROOT_DIR = path.join(__dirname, '..');
const CONTENT_DIR = path.join(ROOT_DIR, 'content');
const DRAFTS_DIR = path.join(CONTENT_DIR, 'drafts');
const ADMIN_DIR = path.join(ROOT_DIR, 'admin');

// Ensure drafts directories exist
fs.mkdirSync(path.join(DRAFTS_DIR, 'properties'), { recursive: true });
fs.mkdirSync(path.join(DRAFTS_DIR, 'rooms'), { recursive: true });

// --------------------------------------------------------------------------
// REQUEST PARSING HELPERS
// --------------------------------------------------------------------------
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 50 * 1024 * 1024) { // 50MB max for images
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': `http://localhost:${PORT}`,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: true, message });
}

// --------------------------------------------------------------------------
// STATIC FILE SERVER FOR /admin/
// --------------------------------------------------------------------------
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2'
};

const PUBLIC_ROOT_FILES = new Set([
  'index.html',
  '404.html',
  'style.css',
  'main.js',
  'properties-data.js',
  'property-page.js',
  'favicon.svg'
]);

function serveStatic(req, res, pathname) {
  let filePath = null;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    let relativePath = pathname.replace(/^\/admin/, '');
    if (!relativePath || relativePath === '/') relativePath = '/index.html';
    const safePath = path.normalize(relativePath).replace(/^(\.\.[\/\\])+/, '');
    filePath = path.join(ADMIN_DIR, safePath);
  } else if (pathname === '/' || pathname === '') {
    filePath = path.join(ROOT_DIR, 'index.html');
  } else if (pathname.startsWith('/properties/') || pathname.startsWith('/assets/') || pathname.startsWith('/audio/')) {
    const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
    let candidate = path.join(ROOT_DIR, safePath);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      candidate = path.join(candidate, 'index.html');
    }
    filePath = candidate;
  } else {
    const cleanName = pathname.replace(/^\/+/, '');
    if (PUBLIC_ROOT_FILES.has(cleanName)) {
      filePath = path.join(ROOT_DIR, cleanName);
    }
  }

  if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
}

// --------------------------------------------------------------------------
// LOCAL HTTP ROUTER
// --------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': `http://localhost:${PORT}`,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  try {
    // 1. API ROUTES
    if (pathname.startsWith('/api/')) {
      
      // GET /api/properties - list all properties (with draft indicators)
      if (pathname === '/api/properties' && req.method === 'GET') {
        const propDir = path.join(CONTENT_DIR, 'properties');
        const files = fs.readdirSync(propDir).filter(f => f.endsWith('.json'));
        const props = files.map(f => {
          const prodData = JSON.parse(fs.readFileSync(path.join(propDir, f), 'utf8'));
          const draftFile = path.join(DRAFTS_DIR, 'properties', f);
          const hasDraft = fs.existsSync(draftFile);
          return {
            ...prodData,
            hasDraft: hasDraft,
            draftUpdatedAt: hasDraft ? fs.statSync(draftFile).mtime : null
          };
        }).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

        return sendJson(res, 200, props);
      }

      // GET /api/properties/:slug - get property with full related data (and draft if present)
      const propDetailMatch = pathname.match(/^\/api\/properties\/([a-z0-9-]+)$/);
      if (propDetailMatch && req.method === 'GET') {
        const slug = propDetailMatch[1];
        const propFile = path.join(CONTENT_DIR, 'properties', `${slug}.json`);
        if (!fs.existsSync(propFile)) return sendError(res, 404, `Property ${slug} not found`);

        const prodData = JSON.parse(fs.readFileSync(propFile, 'utf8'));
        const draftFile = path.join(DRAFTS_DIR, 'properties', `${slug}.json`);
        const hasDraft = fs.existsSync(draftFile);
        let propData = prodData;

        if (hasDraft) {
          const draftContent = JSON.parse(fs.readFileSync(draftFile, 'utf8'));
          propData = { ...prodData, ...draftContent, hasDraft: true, draftUpdatedAt: fs.statSync(draftFile).mtime };
        } else {
          propData.hasDraft = false;
        }

        // Load related data
        const readIf = (sub, file) => {
          const p = path.join(CONTENT_DIR, sub, file);
          return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : [];
        };

        propData.rooms = readIf('rooms', `${slug}.json`);
        propData.pricing = readIf('pricing', `${slug}.json`);
        propData.experiences = readIf('experiences', `${slug}.json`);
        propData.dining = readIf('dining', `${slug}.json`);
        propData.travel = readIf('travel', `${slug}.json`);
        propData.testimonials = readIf('testimonials', `${slug}.json`);

        return sendJson(res, 200, propData);
      }

      // POST /api/properties/:slug - save property (supports isDraft: true)
      if (propDetailMatch && req.method === 'POST') {
        const slug = propDetailMatch[1];
        const body = await parseJsonBody(req);
        body.slug = slug;
        body.updatedAt = new Date().toISOString();

        // Check if saving as a draft
        if (body.isDraft || body.status === 'draft') {
          // Save draft locally, do NOT touch properties-data.js or production content
          const draftPath = path.join(DRAFTS_DIR, 'properties', `${slug}.json`);
          fs.writeFileSync(draftPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, {
            success: true,
            isDraft: true,
            message: `Draft for ${slug} saved locally. Production content remains unchanged.`
          });
        }

        // Production Save
        const propFile = path.join(CONTENT_DIR, 'properties', `${slug}.json`);
        fs.writeFileSync(propFile, JSON.stringify(body, null, 2), 'utf8');

        // Remove any draft if it existed
        const draftPath = path.join(DRAFTS_DIR, 'properties', `${slug}.json`);
        if (fs.existsSync(draftPath)) fs.unlinkSync(draftPath);

        // Synchronize to properties-data.js
        syncContent();

        return sendJson(res, 200, { success: true, isDraft: false, message: `Property ${slug} saved and synchronized` });
      }

      // POST /api/properties/:slug/discard-draft - discard active draft
      const discardMatch = pathname.match(/^\/api\/properties\/([a-z0-9-]+)\/discard-draft$/);
      if (discardMatch && req.method === 'POST') {
        const slug = discardMatch[1];
        const draftPath = path.join(DRAFTS_DIR, 'properties', `${slug}.json`);
        if (fs.existsSync(draftPath)) {
          fs.unlinkSync(draftPath);
          return sendJson(res, 200, { success: true, message: `Draft for ${slug} discarded. Production content restored.` });
        }
        return sendJson(res, 200, { success: true, message: 'No draft existed.' });
      }

      // GET /api/properties/:slug/preview - preview content with draft applied
      const previewMatch = pathname.match(/^\/api\/properties\/([a-z0-9-]+)\/preview$/);
      if (previewMatch && req.method === 'GET') {
        const slug = previewMatch[1];
        const propFile = path.join(CONTENT_DIR, 'properties', `${slug}.json`);
        if (!fs.existsSync(propFile)) return sendError(res, 404, `Property ${slug} not found`);

        let data = JSON.parse(fs.readFileSync(propFile, 'utf8'));
        const draftFile = path.join(DRAFTS_DIR, 'properties', `${slug}.json`);
        if (fs.existsSync(draftFile)) {
          const draftData = JSON.parse(fs.readFileSync(draftFile, 'utf8'));
          data = { ...data, ...draftData, isPreviewingDraft: true };
        }
        return sendJson(res, 200, data);
      }

      // GET /api/rooms - list all rooms
      if (pathname === '/api/rooms' && req.method === 'GET') {
        const roomsDir = path.join(CONTENT_DIR, 'rooms');
        const files = fs.readdirSync(roomsDir).filter(f => f.endsWith('.json'));
        let allRooms = [];
        for (const f of files) {
          const list = JSON.parse(fs.readFileSync(path.join(roomsDir, f), 'utf8'));
          allRooms = allRooms.concat(list);
        }
        return sendJson(res, 200, allRooms);
      }

      // POST /api/rooms/:slug - update rooms with strict validation
      const roomMatch = pathname.match(/^\/api\/rooms\/([a-z0-9-]+)$/);
      if (roomMatch && req.method === 'POST') {
        const slug = roomMatch[1];
        const body = await parseJsonBody(req);

        if (!Array.isArray(body)) {
          return sendError(res, 400, 'Rooms payload must be an array');
        }

        // Validate each room
        for (const r of body) {
          if (!r.name || typeof r.name !== 'string') {
            return sendError(res, 400, 'Room category name is required');
          }
          if (r.occupancyStandard !== undefined && (isNaN(r.occupancyStandard) || r.occupancyStandard < 1)) {
            return sendError(res, 400, `Invalid standard occupancy for "${r.name}". Must be at least 1.`);
          }
          if (r.occupancyMax !== undefined && (isNaN(r.occupancyMax) || r.occupancyMax < r.occupancyStandard)) {
            return sendError(res, 400, `Invalid maximum occupancy for "${r.name}". Cannot be less than standard occupancy.`);
          }
          if (r.areaSqFt !== undefined && r.areaSqFt !== null && (isNaN(r.areaSqFt) || r.areaSqFt < 0)) {
            return sendError(res, 400, `Invalid room area for "${r.name}". Cannot be negative.`);
          }
        }

        fs.writeFileSync(path.join(CONTENT_DIR, 'rooms', `${slug}.json`), JSON.stringify(body, null, 2), 'utf8');
        syncContent();
        return sendJson(res, 200, { success: true, message: `Rooms for ${slug} saved and synchronized` });
      }

      // GET & POST /api/pricing/:slug - pricing plans with strict validation
      const pricingMatch = pathname.match(/^\/api\/pricing\/([a-z0-9-]+)$/);
      if (pricingMatch) {
        const slug = pricingMatch[1];
        const pPath = path.join(CONTENT_DIR, 'pricing', `${slug}.json`);

        if (req.method === 'GET') {
          return sendJson(res, 200, fs.existsSync(pPath) ? JSON.parse(fs.readFileSync(pPath, 'utf8')) : []);
        }

        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          if (!Array.isArray(body)) return sendError(res, 400, 'Pricing plans payload must be an array');

          // Validate each pricing plan
          const validPlanTypes = ['EP', 'CP', 'MAP', 'AP', 'CUSTOM'];
          for (const plan of body) {
            if (!plan.planName) return sendError(res, 400, 'Pricing plan name is required');
            if (plan.planType && !validPlanTypes.includes(plan.planType)) {
              return sendError(res, 400, `Invalid plan type "${plan.planType}". Must be one of EP, CP, MAP, AP, CUSTOM.`);
            }
            if (plan.basePrice !== null && plan.basePrice !== undefined) {
              const numPrice = Number(plan.basePrice);
              if (isNaN(numPrice) || numPrice < 0) {
                return sendError(res, 400, `Invalid base price "${plan.basePrice}" for "${plan.planName}". Price cannot be negative or invalid.`);
              }
            }
            if (plan.extraPersonPrice !== undefined && Number(plan.extraPersonPrice) < 0) {
              return sendError(res, 400, 'Extra person price cannot be negative.');
            }
            if (plan.taxPercentage !== undefined && Number(plan.taxPercentage) < 0) {
              return sendError(res, 400, 'Tax percentage cannot be negative.');
            }
          }

          fs.writeFileSync(pPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: `Pricing plans for ${slug} saved` });
        }
      }

      // GET & POST /api/policies
      if (pathname === '/api/policies') {
        const pPath = path.join(CONTENT_DIR, 'policies', 'policies.json');
        if (req.method === 'GET') {
          return sendJson(res, 200, JSON.parse(fs.readFileSync(pPath, 'utf8')));
        }
        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          fs.writeFileSync(pPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: 'Policies updated' });
        }
      }

      // GET & POST /api/faqs
      if (pathname === '/api/faqs') {
        const fPath = path.join(CONTENT_DIR, 'faqs', 'faqs.json');
        if (req.method === 'GET') {
          return sendJson(res, 200, JSON.parse(fs.readFileSync(fPath, 'utf8')));
        }
        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          fs.writeFileSync(fPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: 'FAQs updated' });
        }
      }

      // GET & POST /api/settings
      if (pathname === '/api/settings') {
        const sPath = path.join(CONTENT_DIR, 'website-settings.json');
        if (req.method === 'GET') {
          return sendJson(res, 200, JSON.parse(fs.readFileSync(sPath, 'utf8')));
        }
        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          body.updatedAt = new Date().toISOString();
          fs.writeFileSync(sPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: 'Settings updated' });
        }
      }

      // GET & POST /api/amenities
      if (pathname === '/api/amenities') {
        const aPath = path.join(CONTENT_DIR, 'amenities', 'amenities.json');
        if (req.method === 'GET') {
          return sendJson(res, 200, fs.existsSync(aPath) ? JSON.parse(fs.readFileSync(aPath, 'utf8')) : []);
        }
        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          if (!Array.isArray(body)) return sendError(res, 400, 'Amenities payload must be an array');
          fs.writeFileSync(aPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: 'Amenities updated' });
        }
      }

      // GET & POST /api/seo
      if (pathname === '/api/seo') {
        const seoPath = path.join(CONTENT_DIR, 'seo', 'seo.json');
        if (req.method === 'GET') {
          return sendJson(res, 200, fs.existsSync(seoPath) ? JSON.parse(fs.readFileSync(seoPath, 'utf8')) : {});
        }
        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          fs.writeFileSync(seoPath, JSON.stringify(body, null, 2), 'utf8');
          return sendJson(res, 200, { success: true, message: 'SEO metadata updated' });
        }
      }

      // Per-property modular content routes: experiences, dining, travel, testimonials
      const propSectionMatch = pathname.match(/^\/api\/(experiences|dining|travel|testimonials)\/([a-z0-9-]+)$/);
      if (propSectionMatch) {
        const [, section, slug] = propSectionMatch;
        const secPath = path.join(CONTENT_DIR, section, `${slug}.json`);
        const isArraySection = section === 'experiences' || section === 'testimonials';
        const fallback = isArraySection ? [] : {};

        if (req.method === 'GET') {
          return sendJson(res, 200, fs.existsSync(secPath) ? JSON.parse(fs.readFileSync(secPath, 'utf8')) : fallback);
        }

        if (req.method === 'POST') {
          const body = await parseJsonBody(req);
          if (isArraySection && !Array.isArray(body)) {
            return sendError(res, 400, `${section} payload must be an array`);
          }
          fs.mkdirSync(path.join(CONTENT_DIR, section), { recursive: true });
          fs.writeFileSync(secPath, JSON.stringify(body, null, 2), 'utf8');
          if (section === 'experiences' || section === 'testimonials') {
            syncContent();
          }
          return sendJson(res, 200, { success: true, message: `${section} for ${slug} saved` });
        }
      }

      // GET /api/media - list local media assets
      if (pathname === '/api/media' && req.method === 'GET') {
        const mediaList = [];
        const propsDir = path.join(ROOT_DIR, 'properties');
        if (fs.existsSync(propsDir)) {
          const propFolders = fs.readdirSync(propsDir);
          for (const folder of propFolders) {
            const fPath = path.join(propsDir, folder);
            if (fs.statSync(fPath).isDirectory()) {
              const files = fs.readdirSync(fPath).filter(f => /\.(webp|jpg|png|avif)$/i.test(f));
              files.forEach(f => {
                const stat = fs.statSync(path.join(fPath, f));
                mediaList.push({
                  filename: f,
                  propertySlug: folder,
                  url: `./properties/${folder}/${f}`,
                  sizeBytes: stat.size,
                  modifiedAt: stat.mtime
                });
              });
            }
          }
        }
        return sendJson(res, 200, mediaList);
      }

      // POST /api/media/upload - upload base64 image
      if (pathname === '/api/media/upload' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        const { propertySlug, filename, base64Data } = body;
        if (!propertySlug || !filename || !base64Data) {
          return sendError(res, 400, 'propertySlug, filename, and base64Data are required');
        }

        const safeSlug = propertySlug.replace(/[^a-z0-9-]/g, '');
        const targetDir = path.join(ROOT_DIR, 'properties', safeSlug);
        if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

        // Sanitize filename against path traversal
        const baseFilename = path.basename(filename).toLowerCase().replace(/[^a-z0-9.-]/g, '_');
        const targetPath = path.join(targetDir, baseFilename);

        const buffer = Buffer.from(base64Data.replace(/^data:image\/\w+;base64,/, ''), 'base64');
        fs.writeFileSync(targetPath, buffer);

        return sendJson(res, 200, {
          success: true,
          url: `./properties/${safeSlug}/${baseFilename}`,
          filename: baseFilename,
          propertySlug: safeSlug
        });
      }

      // DELETE /api/media - safe deletion of test/temporary images only
      if (pathname === '/api/media' && req.method === 'DELETE') {
        const body = await parseJsonBody(req);
        const { propertySlug, filename } = body;
        if (!propertySlug || !filename) {
          return sendError(res, 400, 'propertySlug and filename are required');
        }

        const safeSlug = propertySlug.replace(/[^a-z0-9-]/g, '');
        const baseFilename = path.basename(filename);
        const targetPath = path.join(ROOT_DIR, 'properties', safeSlug, baseFilename);

        // Safety check: protect production images (only allow deleting test/disposable images)
        const isDisposable = baseFilename.startsWith('test_') || baseFilename.startsWith('temp_') || baseFilename.startsWith('disposable_');
        if (!isDisposable) {
          return sendError(res, 403, 'Protection policy: Only test/disposable images can be deleted via this endpoint.');
        }

        if (fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
          return sendJson(res, 200, { success: true, message: `Image ${baseFilename} deleted.` });
        }
        return sendError(res, 404, 'File not found');
      }

      // GIT WORKFLOW ENDPOINTS
      // GET /api/git/status
      if (pathname === '/api/git/status' && req.method === 'GET') {
        const branch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT_DIR }).toString().trim();
        const status = execFileSync('git', ['status', '--short'], { cwd: ROOT_DIR }).toString().trim();
        const head = execFileSync('git', ['log', '-1', '--oneline'], { cwd: ROOT_DIR }).toString().trim();
        return sendJson(res, 200, { branch, status, head });
      }

      // GET /api/git/diff
      if (pathname === '/api/git/diff' && req.method === 'GET') {
        const diff = execFileSync('git', ['diff', '--stat'], { cwd: ROOT_DIR }).toString();
        const fullDiff = execFileSync('git', ['diff'], { cwd: ROOT_DIR }).toString();
        return sendJson(res, 200, { stat: diff, diff: fullDiff.slice(0, 15000) });
      }

      // GET /api/git/history
      if (pathname === '/api/git/history' && req.method === 'GET') {
        const rawLog = execFileSync('git', ['log', '-n', '15', '--pretty=format:%H|%h|%ai|%s'], { cwd: ROOT_DIR }).toString().trim();
        const commits = rawLog ? rawLog.split('\n').map(line => {
          const [hash, shortHash, date, ...msgParts] = line.split('|');
          return { hash, shortHash, date, message: msgParts.join('|') };
        }) : [];
        return sendJson(res, 200, commits);
      }

      // POST /api/validate - run test assertions
      if (pathname === '/api/validate' && req.method === 'POST') {
        try {
          syncContent();
          execFileSync('node', ['build-property-pages.cjs'], { cwd: ROOT_DIR });
          const validationOutput = execSync('node validate_phase2.cjs && node verify_http_routes.cjs', { cwd: ROOT_DIR }).toString();
          return sendJson(res, 200, { success: true, output: validationOutput });
        } catch (err) {
          return sendJson(res, 400, { success: false, error: err.stdout ? err.stdout.toString() : err.message });
        }
      }

      // POST /api/git/publish - controlled publish with shell injection immunity
      if (pathname === '/api/git/publish' && req.method === 'POST') {
        const body = await parseJsonBody(req);
        if (!body.confirm) {
          return sendError(res, 400, 'Explicit owner confirmation is required to publish.');
        }

        // Branch protection: enforce feature branch
        const currentBranch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT_DIR }).toString().trim();
        if (currentBranch === 'main') {
          return sendError(res, 403, 'Direct publish on "main" is prohibited. Switch to feature branch.');
        }

        // Strict sanitization of commit message
        let commitMsg = (body.commitMessage || `content: update ITW properties via Local Admin CMS`).trim();
        // Disallow dangerous shell characters
        commitMsg = commitMsg.replace(/[`$;|&><]/g, '');

        try {
          // 1. Promote all active drafts to published
          const draftsPropDir = path.join(DRAFTS_DIR, 'properties');
          if (fs.existsSync(draftsPropDir)) {
            const draftFiles = fs.readdirSync(draftsPropDir).filter(f => f.endsWith('.json'));
            for (const df of draftFiles) {
              const draftData = JSON.parse(fs.readFileSync(path.join(draftsPropDir, df), 'utf8'));
              draftData.status = 'published';
              delete draftData.isDraft;
              fs.writeFileSync(path.join(CONTENT_DIR, 'properties', df), JSON.stringify(draftData, null, 2), 'utf8');
              fs.unlinkSync(path.join(draftsPropDir, df));
            }
          }

          // 2. Sync Content & Rebuild Static Site
          syncContent();
          execFileSync('node', ['build-property-pages.cjs'], { cwd: ROOT_DIR });

          // 3. Validate
          execSync('node validate_phase2.cjs && node verify_http_routes.cjs', { cwd: ROOT_DIR });

          // 4. Stage ONLY approved CMS files explicitly (No wildcards, no user paths)
          execFileSync('git', ['add', 'content/', 'properties-data.js', 'properties/', 'sitemap.xml', 'public/sitemap.xml'], { cwd: ROOT_DIR });

          // 5. Commit using execFileSync (Immune to shell injection)
          execFileSync('git', ['commit', '-m', commitMsg], { cwd: ROOT_DIR });
          const newHead = execFileSync('git', ['log', '-1', '--oneline'], { cwd: ROOT_DIR }).toString().trim();

          // 6. Push ONLY if explicitly requested (and never force push)
          let pushResult = 'Commit created locally on feature branch. Push not requested.';
          if (body.pushToGitHub) {
            pushResult = execFileSync('git', ['push', 'origin', currentBranch], { cwd: ROOT_DIR }).toString().trim();
          }

          return sendJson(res, 200, {
            success: true,
            commit: newHead,
            pushResult: pushResult,
            message: 'Content published locally.'
          });
        } catch (err) {
          return sendJson(res, 500, {
            success: false,
            error: err.stdout ? err.stdout.toString() : err.message
          });
        }
      }

      return sendError(res, 404, 'Endpoint not found');
    }

    // 2. STATIC ASSETS SERVING FOR ADMIN DASHBOARD
    serveStatic(req, res, pathname);

  } catch (err) {
    console.error('[ITW CMS Error]', err);
    sendError(res, 500, err.message || 'Internal server error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`
╔════════════════════════════════════════════════════════════════╗
║                                                                ║
║         ITW LOCAL CMS & ADMIN DASHBOARD IS RUNNING             ║
║                                                                ║
║   Admin URL: http://${HOST}:${PORT}/admin/                     ║
║   Source:    ${CONTENT_DIR}                                    ║
║   Security:  Bound strictly to localhost (127.0.0.1)           ║
║   Database:  Local JSON Content Store (No Supabase)            ║
║                                                                ║
╚════════════════════════════════════════════════════════════════╝
`);
});
