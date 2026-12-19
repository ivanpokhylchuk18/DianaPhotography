// Browser DOM tests; all network calls are intercepted. No live data or emails.
const { chromium, webkit } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setup } = require('./regression.cjs');
const root = path.resolve(__dirname, '..');
const backend = setup();
backend.post({name:'Test Client',email:'test@example.com',session_type:'Wedding',preferred_date:'2027-06-10',message:'Test inquiry'});
backend.post({action:'submit_review',name:'Test Reviewer',rating:5,message:'Test review'});
backend.create('client-one');
const photo=Buffer.from([255,216,255,224,0,1,2,3]);
backend.admin({action:'admin_add_gallery_image',gallery_id:'client-one',file_name:'test.jpg',file_data:photo.toString('base64')});
let failures=0;
(async()=>{
  const engine = process.env.TEST_ENGINE==='webkit' ? webkit : chromium;
  const browser=await engine.launch({headless:true, ...(engine===chromium && process.env.BROWSER_EXECUTABLE ? {executablePath:process.env.BROWSER_EXECUTABLE} : {})});
  try {
    const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
    context.setDefaultTimeout(10000);
    await context.route(/^https?:/, async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='preview.test') return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADElEQVR4nGNgGB4AAADIAAGtQHYiAAAAAElFTkSuQmCC','base64')});
      if(url.hostname==='script.google.com') {
        const result=route.request().method()==='POST' ? backend.post(route.request().postDataJSON()) : backend.get(Object.fromEntries(url.searchParams));
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
      }
      if(url.hostname!=='studio.test') return route.fulfill({status:200,contentType:'text/plain',body:''});
      const name=decodeURIComponent(url.pathname).replace(/^\//,'');
      const target=path.resolve(root,name||'index.html');
      if(!target.startsWith(root+path.sep)||!fs.existsSync(target)) return route.fulfill({status:404,body:'Missing local file'});
      const contentType={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png'}[path.extname(target)]||'application/octet-stream';
      return route.fulfill({status:200,contentType,body:fs.readFileSync(target)});
    });
    async function check(name, run) {
      const page=await context.newPage();const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      try {await run(page);assert.deepEqual(errors,[]);console.log('PASS '+name);}
      catch(error){failures++;console.error('FAIL '+name+': '+error.message);}
      finally{await page.close();}
    }
    async function mobileGallery(page, count, platform='iPhone', mode='normal', size=8) {
      await page.setViewportSize({width:375,height:812});
      await page.addInitScript(({platform,mode})=>{
        Object.defineProperty(navigator,'userAgent',{value:platform});
        window.shares=[];
        navigator.canShare=({files})=>mode!=='unsupported' && files.length<=(mode==='limited'?14:platform==='Android'?10:20);
        navigator.share=async payload=>{
          if(!navigator.userActivation.isActive || Object.keys(payload).join()!=='files') throw Error('Invalid share');
          if(mode==='cancel') { mode='normal'; throw new DOMException('Cancelled','AbortError'); }
          if(mode==='reject') { mode='normal'; throw new DOMException('Too many','NotAllowedError'); }
          window.shares.push(await Promise.all(payload.files.map(async f=>({
            name:f.name,type:f.type,bytes:[...new Uint8Array(await f.arrayBuffer())]
          }))));
        };
      },{platform,mode});
      const ids=[];
      await page.route('https://script.google.com/**',async route=>{
        const body=route.request().postDataJSON();
        if(body.action==='get_gallery') return route.fulfill({json:{success:true,images:Array.from({length:count},(_,i)=>({
          file_id:String(i), filename:'same.jpg',size,url:'https://preview.test/thumb'
        }))}});
        const id=Number(body.file_id);ids.push(id);
        const original=Buffer.from(photo);original[7]=id;
        if(mode==='failure' && ids.length===1) return route.fulfill({json:{success:false,error:'Photo unavailable'}});
        return route.fulfill({json:{success:true,size:8,file_data:original.toString('base64')}});
      });
      await page.goto('https://studio.test/gallery.html?id=example');
      await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
      await page.locator('#galleryView').waitFor();
      return ids;
    }
    await check('200 mobile originals are shared in order with fresh taps and explicit confirmation',async page=>{
      const ids=await mobileGallery(page,200);
      const action=page.locator('#phoneAction'),confirm=page.locator('#phoneConfirm');
      await action.click();
      for(let part=0;part<10;part++) {
        await action.filter({hasText:'Open share menu'}).click({timeout:5000});
        await confirm.waitFor({timeout:4000});
        if(part===0) {
          assert.equal(ids.length,20);
          assert.equal(await page.locator('#phoneProgress').evaluate(p=>p.value),0);
          if(process.env.UI_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.UI_SCREENSHOT_DIR,'phone-save.png')});
        }
        await confirm.click();
      }
      assert.match(await page.locator('#phoneStatus').innerText(),/confirmed 200 of 200/);
      assert.deepEqual(await page.evaluate(()=>window.shares.map(group=>group.length)),Array(10).fill(20));
      const files=await page.evaluate(()=>window.shares.flat());
      assert.equal(files.length,200);assert.equal(new Set(files.map(f=>f.name)).size,200);
      assert.equal(ids.length,200);
      files.forEach((file,i)=>{assert.equal(file.type,'image/jpeg');assert.deepEqual(file.bytes,[255,216,255,224,0,1,2,i]);});
    });
    await check('iPhone groups 20 large originals and resizes without losing its place',async page=>{
      await mobileGallery(page,42,'iPhone','normal',16*1024*1024);
      const sizes=page.locator('#phoneSize'), groups=page.locator('#phoneGroup');
      assert.equal(await sizes.inputValue(),'20');
      assert.deepEqual(await groups.locator('option').allTextContents(),['Photos 1–20','Photos 21–40','Photos 41–42']);
      await groups.selectOption('1');
      for (const n of [10,5,3,20]) {
        await sizes.selectOption(String(n));
        assert.equal(await page.locator('#phoneAction').textContent(),'Prepare photos 21–'+(20+n));
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    });
    await check('desktop-mode iPad bounds the total size of extra large groups',async page=>{
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'platform',{value:'MacIntel'});
        Object.defineProperty(navigator,'maxTouchPoints',{value:5});
      });
      await mobileGallery(page,25,'Macintosh','normal',20*1024*1024);
      assert.equal(await page.locator('#phoneAction').textContent(),'Prepare photos 1–16');
      await page.locator('#phoneSize').selectOption('5');
      assert.equal(await page.locator('#phoneGroup option').count(),5);
    });
    await check('Android retains the shared byte limit for large originals',async page=>{
      await mobileGallery(page,12,'Android','normal',16*1024*1024);
      assert(await page.locator('#phoneSize').isHidden());
      assert.equal(await page.locator('#phoneAction').textContent(),'Prepare photos 1–3');
    });
    await check('limited share menu uses the largest accepted set and resumes with the next photo',async page=>{
      const ids=await mobileGallery(page,20,'iPhone','limited');
      const action=page.locator('#phoneAction');
      await action.click();
      await action.filter({hasText:'14 photos'}).click();
      await page.locator('#phoneConfirm').click();
      assert.match(await page.locator('#phoneStatus').textContent(),/Photos 15–20 ready/);
      assert.equal(ids.length,20);
      await page.locator('#phoneSize').selectOption('5');
      assert.equal(await action.textContent(),'Prepare photos 15–19');
      assert.equal(await page.locator('#phoneProgress').evaluate(p=>p.value),14);
    });
    await check('mobile prepares decodable private JPEG and PNG originals without sending credentials to the share target',async page=>{
      const gallery=setup();gallery.create('client-real');
      const originals=['Diana1 (1).jpeg','logo.png'].map(name=>fs.readFileSync(path.join(root,'images',name)));
      for (const [i,bytes] of originals.entries()) {
        const result=gallery.admin({action:'admin_add_gallery_image',gallery_id:'client-real',file_name:['real.jpg','real.png'][i],file_data:bytes.toString('base64')});
        assert(result.success);
      }
      await page.route('https://script.google.com/**',route=>route.fulfill({json:gallery.post(route.request().postDataJSON())}));
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'userAgent',{value:'iPhone'});
        navigator.canShare=({files})=>files.length<=20;
        navigator.share=async payload=>{
          if(!navigator.userActivation.isActive || Object.keys(payload).join()!=='files') throw Error('Unexpected share');
          window.originals=await Promise.all(payload.files.map(async f=>{
            const url=URL.createObjectURL(f);
            const img=new Image();img.src=url;await img.decode();URL.revokeObjectURL(url);
            const hash=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
            return [f.type,Array.from(new Uint8Array(hash))];
          }));
        };
      });
      await page.goto('https://studio.test/gallery.html?id=client-real');
      await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
      await page.locator('#phoneAction').click();
      await page.locator('#phoneAction').filter({hasText:'Open share menu'}).click();
      await page.locator('#phoneConfirm').waitFor();
      const files=await page.evaluate(()=>window.originals);
      assert.deepEqual(files,originals.map((bytes,i)=>[['image/jpeg','image/png'][i],Array.from(require('node:crypto').createHash('sha256').update(bytes).digest())]));
    });
    for(const mode of ['cancel','reject','failure','unsupported']) await check('mobile sharing handles '+mode,async page=>{
      const ids=await mobileGallery(page,12,'Android',mode);
      const action=page.locator('#phoneAction');
      if(mode==='unsupported') {
        assert(await action.isHidden());assert(await page.locator('#phoneHelp p').first().isVisible());
        assert(await page.locator('#downloadAllBtn').isEnabled());return;
      }
      await page.locator('#phoneGroup').selectOption('1');
      await action.click();
      if(mode==='failure') {
        await page.locator('#phoneStatus').filter({hasText:'could not be prepared'}).waitFor({timeout:4000});
        await action.click();
      }
      await action.filter({hasText:'Open share menu'}).click({timeout:4000});
      if(mode!=='failure') {
        assert(await page.locator('#phoneConfirm').isHidden());
        await action.click();
        assert.equal(ids.length,2);
      }
      await page.locator('#phoneConfirm').waitFor({timeout:4000});
      assert(ids.every(id=>id>=10));
      assert.equal(await page.evaluate(()=>window.shares[0].length),mode==='reject'?1:2);
    });
    await check('cancel preparation, retry, and fall back to the original when a single share fails',async page=>{
      await mobileGallery(page,1,'iPhone','reject');
      const action=page.locator('#phoneAction');
      const delay=route=>new Promise(resolve=>setTimeout(resolve,600)).then(()=>route.fallback());
      await page.route('https://script.google.com/**',delay);
      await action.click();assert(await page.locator('#downloadAllBtn').isDisabled());
      await page.locator('#phoneCancel').click();
      await page.locator('#phoneStatus').filter({hasText:'cancelled'}).waitFor();
      await page.unroute('https://script.google.com/**',delay);
      await action.click();await action.filter({hasText:'Open share menu'}).click();
      await page.locator('#phoneStatus').filter({hasText:'Touch and hold'}).waitFor();
      assert.match(await page.locator('#phoneFallback').getAttribute('src'),/^blob:/);
      assert(await page.locator('#downloadAllBtn').isEnabled());
      await page.locator('#phoneConfirm').click();
      assert.equal(await page.locator('#phoneFallback').getAttribute('src'),null);
      await page.locator('#lockGallery').click();
      await page.locator('#galleryPass').waitFor();
      assert.equal(await page.locator('#galleryPass').inputValue(),'');
      assert.equal(await page.locator('.gallery-item').count(),0);
    });
    await check('password visibility includes dynamically created gallery passwords',async page=>{
      async function toggle(id) {
        const input=page.locator('#'+id);await input.fill('visibility-test');
        const button=page.locator(`button[aria-controls="${id}"]`);
        await button.click();assert.equal(await input.getAttribute('type'),'text');
        assert.equal(await input.inputValue(),'visibility-test');
        await button.click();assert.equal(await input.getAttribute('type'),'password');
      }
      await page.goto('https://studio.test/gallery.html?id=client-one');await toggle('galleryPass');
      await page.goto('https://studio.test/admin.html');await toggle('gateToken');
      await page.locator('#gateToken').fill('admin-secret');await page.locator('#loginBtn').click();
      await page.getByRole('button',{name:'Client Galleries',exact:true}).click();
      const row=page.locator('#galleriesList tr').first();
      assert(!(await row.innerText()).includes('a-strong-password'));
      await row.getByRole('button',{name:'Show password'}).click();
      await row.getByText('a-strong-password').waitFor();
      await page.getByRole('button',{name:'Manage Bookings'}).click();
      assert(!(await row.textContent()).includes('a-strong-password'));
      await page.getByRole('button',{name:'Client Galleries',exact:true}).click();
      await page.locator('#newGalleryBtn').click();await toggle('galPassword');
    });
    await check('client viewer supports keyboard, swipe, wraparound and focus restoration',async page=>{
      await page.setViewportSize({width:390,height:844});
      await page.route('https://script.google.com/**',async route=>{
        const result=backend.post(route.request().postDataJSON());
        if(result.images) result.images=[1,2,3].map(n=>({file_id:String(n),filename:`photo-${n}.jpg`,url:`https://preview.test/${n}`}));
        await route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
      });
      await page.goto('https://studio.test/gallery.html?id=client-one');
      await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
      const tile=page.locator('.gallery-item').first();await tile.focus();await page.keyboard.press('Enter');
      const img=page.locator('#lightboxImg');assert.equal(await img.getAttribute('alt'),'photo-1.jpg');
      await page.keyboard.press('ArrowRight');assert.equal(await img.getAttribute('alt'),'photo-2.jpg');
      await page.getByRole('button',{name:'Next photo',exact:true}).click();assert.equal(await img.getAttribute('alt'),'photo-3.jpg');
      await img.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:300,clientY:300}]});
      await img.dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:70,clientY:310}]});
      assert.equal(await img.getAttribute('alt'),'photo-1.jpg');
      await page.keyboard.press('ArrowLeft');assert.equal(await img.getAttribute('alt'),'photo-3.jpg');
      await img.evaluate(node=>node.decode());
      await img.click();assert(await page.locator('#lightbox').isVisible());
      await page.keyboard.press('Escape');assert(await page.locator('#lightbox').isHidden());
      assert(await tile.evaluate(node=>node===document.activeElement));
    });
    await check('homepage photo carousel arrows are visible and navigate',async page=>{
      await page.goto('https://studio.test/index.html');
      const photo=page.locator('#portfolioPhoto');const first=await photo.getAttribute('src');
      assert(await page.locator('#portfolioPrev').isVisible());assert(await page.locator('#portfolioNext').isVisible());
      await page.locator('#portfolioNext').click();
      await page.waitForFunction(original=>document.getElementById('portfolioPhoto').getAttribute('src')!==original,first);
      await page.locator('#portfolioPrev').click();
      await page.waitForFunction(original=>document.getElementById('portfolioPhoto').getAttribute('src')===original,first);
    });
    for (const kind of ['gallery','portfolio']) for (const width of [1280,390]) {
      await check(`${kind} has visible clickable side arrows at ${width}px`,async page=>{
        const height=900;await page.setViewportSize({width,height});
        if(kind==='gallery') {
          await page.route('https://script.google.com/**',async route=>{
            const result=backend.post(route.request().postDataJSON());
            if(result.images) result.images=[1,2,3].map(n=>({file_id:String(n),filename:`Photo ${n}`,url:`https://studio.test/images/Diana1%20(2).jpeg?photo=${n}`}));
            await route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
          });
          await page.goto('https://studio.test/gallery.html?id=client-one');
          await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
          await page.locator('.gallery-item').first().click();
        } else {
          await page.goto('https://studio.test/portfolio.html');
          await page.locator('.portfolio-folder-card').first().click();
          await page.locator('#dynamicPortfolioGrid .portfolio-item').first().click();
        }
        const prev=page.getByRole('button',{name:'Previous photo',exact:true});
        const next=page.getByRole('button',{name:'Next photo',exact:true});
        for(const button of [prev,next]) {
          assert(await button.isVisible());assert(await button.isEnabled());
          const b=await button.boundingBox();assert(b.width>=44 && b.height>=44);
          assert(b.x>=0 && b.x+b.width<=width && b.y>=0 && b.y+b.height<=height);
          assert(Math.abs(b.y+b.height/2-height/2)<2,'arrows must sit beside the photo');
          assert(await button.evaluate(node=>{const b=node.getBoundingClientRect();return node===document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);}), 'arrow must not be covered');
        }
        assert((await prev.boundingBox()).x<width/4);assert((await next.boundingBox()).x>width*3/4);
        const photo=page.locator(kind==='gallery'?'#lightboxImg':'#lightboxImage');
        const first=await photo.getAttribute('src');await next.click();assert.notEqual(await photo.getAttribute('src'),first);
        await prev.click();assert.equal(await photo.getAttribute('src'),first);
        if(process.env.UI_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.UI_SCREENSHOT_DIR,`viewer-${kind}-${width}.png`)});
      });
    }
    for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.html'))) {
      await check('page load '+name,async page=>{
        await page.goto('https://studio.test/'+name);await page.waitForLoadState('load');
        const duplicateIds=await page.locator('[id]').evaluateAll(nodes=>nodes.map(n=>n.id).filter((id,i,ids)=>ids.indexOf(id)!==i));
        assert.deepEqual(duplicateIds,[]);
      });
    }
    await check('admin login, bookings, details, tabs, reviews, deliveries, portfolio upload',async page=>{
      await page.goto('https://studio.test/admin.html');
      await page.locator('#gateToken').fill('admin-secret');await page.locator('#loginBtn').click();
      await page.getByRole('button',{name:'View',exact:true}).first().waitFor();
      assert.match(await page.locator('#bookingTableBody').innerText(),/Test Client/);
      await page.getByRole('button',{name:'View',exact:true}).first().click();
      await page.locator('#modalStatus').selectOption('Confirmed');await page.locator('#saveBookingButton').click();
      await page.locator('#bookingModal').waitFor({state:'hidden'});
      await page.getByRole('button',{name:'Client Deliveries',exact:true}).click();
      assert.match(await page.locator('#clientDeliveriesTableBody').innerText(),/Test Client/);
      await page.getByRole('button',{name:'Portfolio Manager',exact:true}).click();
      assert(await page.locator('#dropZone').isVisible());
      assert.match(await page.locator('#reviewsTableBody').innerText(),/Test Reviewer/);
      await page.locator('#fileInput').setInputFiles({name:'portfolio.jpg',mimeType:'image/jpeg',buffer:photo});
      await page.getByRole('button',{name:'Publish Assets to Live Portfolio'}).click();
      await page.locator('#portfolioUploadStatus').filter({hasText:'1 succeeded; 0 failed'}).waitFor();
      await page.getByRole('button',{name:'Client Galleries',exact:true}).click();
      assert.match(await page.locator('#galleriesList').innerText(),/client-one/);
    });
    await check('public portfolio folder grid visible and opens lightbox',async page=>{
      await page.goto('https://studio.test/portfolio.html');
      await page.locator('.portfolio-folder-card').first().waitFor({state:'attached'});
      assert(await page.locator('#folderDirectoryGrid').isVisible(),'Folder grid is hidden by CSS');
      await page.locator('.portfolio-folder-card').first().click();await page.locator('#dynamicPortfolioGrid .portfolio-item').first().click();
      assert(await page.locator('#imageLightbox').isVisible());
    });
    for (const brokenSection of ['bookings','reviews']) {
      await check('malformed '+brokenSection+' does not blank the other admin section',async page=>{
        await page.route('https://script.google.com/**',async route=>{
          const payload=route.request().postDataJSON();
          const result=backend.post(payload);
          if(payload.action==='admin_fetch_all') result[brokenSection]=null;
          await route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
        });
        await page.goto('https://studio.test/admin.html');
        await page.locator('#gateToken').fill('admin-secret');await page.locator('#loginBtn').click();
        const brokenTable=brokenSection==='bookings'?'#bookingTableBody':'#reviewsTableBody';
        await page.locator(brokenTable).filter({hasText:'invalid '+brokenSection+' data'}).waitFor({state:'attached'});
        assert.match(await page.locator(brokenSection==='bookings'?'#reviewsTableBody':'#bookingTableBody').innerText(),/Test (Client|Reviewer)/);
      });
    }
    for(const name of ['index','experience','investment','about','portfolio','contact']) await check(name+' mobile menu and link destinations',async page=>{
      await page.setViewportSize({width:360,height:640});
      await page.goto('https://studio.test/'+name+'.html');
      const links=await page.locator('a[href]').evaluateAll(list=>list.map(el=>el.getAttribute('href')));
      for(const href of links) {
        assert(href && href!=='#');
        if(href.startsWith('#')) assert.equal(await page.locator(href).count(),1);
        else if(!/^(https:|tel:|mailto:)/.test(href)) assert(fs.existsSync(path.join(root,href.split('#')[0])),href);
      }
      const menu=page.locator('#mobileMenu'), hamburger=page.locator('#hamburger');
      assert(await menu.evaluate(node=>node.inert));
      await hamburger.click();
      assert.equal(await hamburger.getAttribute('aria-expanded'),'true');
      assert.equal(await menu.locator('.mobile-nav a').count(),5);
      await page.keyboard.press('Escape');
      assert(await menu.evaluate(node=>node.inert));
      await hamburger.click();
      await menu.locator('.mobile-nav a[href="contact.html"]').click({timeout:3000});
      await page.waitForURL('**/contact.html');
    });
    await check('experience photos and homepage services controls',async page=>{
      await page.goto('https://studio.test/experience.html');
      await page.locator('#experiencePortfolioNext').click();
      await page.locator('#experiencePortfolioProgress').filter({hasText:'02 /'}).waitFor();
      await page.locator('#experiencePortfolioPrev').click();
      await page.locator('#experiencePortfolioProgress').filter({hasText:'01 /'}).waitFor();
      await page.goto('https://studio.test/index.html');
      const active=page.locator('#servicesShowcase .service-card.active');
      const name=await active.innerText();
      await page.locator('.services-next').click();assert.notEqual(await active.innerText(),name);
      await page.locator('.services-prev').click();assert.equal(await active.innerText(),name);
    });
    await check('review keyboard rating, approval, publication and admin sign-out',async page=>{
      await page.goto('https://studio.test/index.html');
      const photo=await page.locator('#portfolioPhoto').getAttribute('src');
      await page.locator('#reviewName').fill('Browser Reviewer');
      await page.locator('.star-button').first().focus();await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#reviewRating').inputValue(),'2');
      await page.locator('#reviewMessage').fill('Our family photos were beautiful!');
      await page.locator('#submitReviewBtn').click();
      await page.locator('#reviewSuccessMessage').waitFor({timeout:4000});
      assert.equal(await page.locator('#portfolioPhoto').getAttribute('src'),photo);
      assert.equal(await page.locator('.review-card').filter({hasText:'Browser Reviewer'}).count(),0);
      await page.goto('https://studio.test/admin.html');
      await page.locator('#gateToken').fill('admin-secret');await page.locator('#loginBtn').click();
      await page.getByRole('button',{name:'Portfolio Manager',exact:true}).click();
      const row=page.locator('#reviewsTableBody tr').filter({hasText:'Browser Reviewer'});
      await row.getByRole('button',{name:'Approve'}).click({timeout:4000});
      await row.getByText('Approved',{exact:true}).waitFor({timeout:4000});
      await page.locator('#signOut').click();
      await page.locator('#gateToken').waitFor();
      assert.equal(await page.locator('#gateToken').inputValue(),'');
      await page.goto('https://studio.test/index.html');
      await page.locator('.review-card').filter({hasText:'Browser Reviewer'}).waitFor({timeout:4000});
    });
    await check('wrong password leaves the gallery locked',async page=>{
      await page.goto('https://studio.test/gallery.html?id=client-one');
      await page.locator('#galleryPass').fill('incorrect');await page.locator('#unlockBtn').click();
      await page.locator('#gateMsg.error').waitFor();
      assert(await page.locator('#galleryView').isHidden());
      assert.equal(await page.locator('.gallery-item').count(),0);
    });
    await check('missing gallery ID displays its error',async page=>{
      await page.goto('https://studio.test/gallery.html');assert(await page.locator('#gateMsg').isVisible(),'Gallery error is inside hidden authGate');
    });
    await check('client unlock renders private previews and opens an authenticated original',async page=>{
      await page.goto('https://studio.test/gallery.html?id=client-one');await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
      await page.locator('#galleryView').waitFor({state:'visible'});assert.equal(await page.locator('#photoGrid img').count(),1);assert(await page.locator('#downloadAllBtn').isEnabled());
      await page.locator('#photoGrid img[src^="data:image/png"]').waitFor();
      await page.locator('.gallery-item').click();
      await page.waitForFunction(()=>document.querySelector('#lightboxImg').src.startsWith('blob:'));
      const original=await page.evaluate(async()=>[...new Uint8Array(await (await fetch(document.querySelector('#lightboxImg').src)).arrayBuffer())]);
      assert.deepEqual(original,[...photo]);
      await page.keyboard.press('Escape');assert.equal(await page.locator('#lightboxImg').getAttribute('src'),null);
    });
    await check('booking wizard completes using native date fallback',async page=>{
      await page.setViewportSize({width:360,height:720});
      await page.goto('https://studio.test/contact.html');await page.locator('.session-card').first().click();
      assert.equal(await page.locator('#preferred_date').getAttribute('type'),'date');
      await page.locator('[name=name]').fill('Browser Client');await page.locator('[name=email]').fill('browser@example.com');
      await page.locator('#preferred_date').fill('2027-06-10');await page.locator('[name=message]').fill('Browser test');
      await page.locator('#nextBtn-2').click();assert(await page.locator('#dateError').isVisible());
      await page.locator('#preferred_date').fill('2027-09-10');
      await page.locator('[name=name]').press('Enter');
      await page.locator('#wizard-step-3').waitFor({timeout:3000});
      assert(await page.locator('#wizard-success').isHidden());
      await page.locator('#submitBtn').click();
      await page.locator('#success-ref-id').filter({hasText:'DO-'}).waitFor();assert(await page.locator('#wizard-success').isVisible());
    });
    await check('real ZIP survives blocked picker and can be saved again without refetching',async page=>{
      await page.goto('https://studio.test/gallery.html?id=client-one');
      await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
      await page.locator('#galleryView').waitFor({state:'visible'});
      await page.evaluate(()=>{window.showSaveFilePicker=async()=>{throw new DOMException('Blocked','SecurityError');};});
      let requests=0;page.on('request',request=>{if(request.postData()?.includes('download_gallery_image')) requests++;});
      const started=page.waitForEvent('download');await page.locator('#downloadAllBtn').click();
      const download=await started;
      const saved=await download.path();
      const z=require('../vendor/zip-core-2.24.0.min.js');
      const reader=new z.ZipReader(new z.Uint8ArrayReader(fs.readFileSync(saved)));
      const entries=await reader.getEntries();assert.equal(entries.length,1);
      assert.deepEqual(Buffer.from(await entries[0].getData(new z.Uint8ArrayWriter(),{useWebWorkers:false})),photo);
      await reader.close();
      assert(await page.locator('#saveZipLink').isVisible());
      const again=page.waitForEvent('download');await page.locator('#saveZipLink').click();await again;
      assert.equal(requests,1,'saving the prepared ZIP must not refetch originals');
    });
    for (const outcome of ['disk','browser','error','cancelled']) {
      await check('ZIP confirmation accurately reports '+outcome,async page=>{
        await page.goto('https://studio.test/gallery.html?id=client-one');
        await page.locator('#galleryPass').fill('a-strong-password');await page.locator('#unlockBtn').click();
        await page.locator('#galleryView').waitFor({state:'visible'});
        // Exercise UI states; regression tests separately validate real ZIP writing and closing.
        await page.evaluate(outcome=>{
          GalleryDownload.save=async ({onProgress,onReady})=>{
            onProgress('Finishing your ZIP download…');
            await new Promise(resolve=>setTimeout(resolve,100));
            if(outcome==='error') throw new Error('Photo unavailable');
            if(outcome==='cancelled') throw new DOMException('Cancelled','AbortError');
            if(outcome==='browser') onReady({url:URL.createObjectURL(new Blob(['zip'])),filename:'client-one-photos.zip'});
            return {count:1,savedToDisk:outcome==='disk'};
          };
        },outcome);
        await page.locator('#downloadAllBtn').click();
        const status=page.locator('#downloadStatus');
        await page.waitForFunction(()=>document.getElementById('downloadStatus').getAttribute('aria-busy')==='false');
        assert(await status.isVisible());
        const message=await status.innerText();
        if(outcome==='disk') assert.match(message,/Download complete.*saved successfully with all 1 original photos/);
        if(outcome==='browser') {
          assert.match(message,/Save your ZIP/);assert(!message.includes('saved successfully'));
          assert(await page.locator('#saveZipLink').isVisible());
          const download=page.waitForEvent('download');await page.locator('#saveZipLink').click();
          assert.equal((await download).suggestedFilename(),'client-one-photos.zip');
        } else assert(await page.locator('#saveZipLink').isHidden());
        if(outcome==='error') {assert.match(message,/Download did not finish: Photo unavailable/);assert.equal(await status.getAttribute('class'),'msg error');}
        if(outcome==='cancelled') {assert.match(message,/Download cancelled/);assert.notEqual(await status.getAttribute('class'),'msg success');}
        assert(await page.locator('#downloadAllBtn').isEnabled());assert(await page.locator('#cancelDownloadBtn').isHidden());
      });
    }
    await check('gallery confirms every image, reports failure, and retries only failed previews',async page=>{
      const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADElEQVR4nGNgGB4AAADIAAGtQHYiAAAAAElFTkSuQmCC','base64');
      const calls={};let fail=true;
      await page.route('https://preview.test/**',async route=>{
        const id=new URL(route.request().url()).pathname;calls[id]=(calls[id]||0)+1;
        if(id==='/2'&&fail) return route.fulfill({status:404,body:''});
        await new Promise(resolve=>setTimeout(resolve,80));
        await route.fulfill({contentType:'image/png',body:png});
      });
      await page.goto('https://studio.test/gallery.html?id=client-one');
      await page.evaluate(()=>{
        document.getElementById('galleryView').style.display='block';
        renderPhotos(Array.from({length:6},(_,i)=>({filename:`photo-${i}`,url:`https://preview.test/${i}`})));
      });
      assert.match(await page.locator('#photoLoadStatus').innerText(),/Loading your gallery/);
      await page.locator('#photoLoadStatus').filter({hasText:'5 of 6 photos loaded. 1 could not load'}).waitFor();
      assert.equal(await page.locator('#photoLoadStatus').getAttribute('class'),'msg error');
      fail=false;await page.locator('#retryPhotosBtn').click();
      await page.locator('#photoLoadStatus').filter({hasText:'all 6 photos have loaded successfully'}).waitFor();
      assert.equal(calls['/2'],2);assert.equal(calls['/0'],1);assert.equal(calls['/5'],1);
      assert(await page.locator('#retryPhotosBtn').isHidden());
    });
    await check('upload completion is visible, counts duplicates, and never calls failures successful',async page=>{
      await page.route('https://script.google.com/**',async route=>{
        const payload=route.request().postDataJSON();
        let result;
        if(payload.action==='admin_add_gallery_image') {
          await new Promise(resolve=>setTimeout(resolve,80));
          result=payload.file_name==='bad.jpg'?{success:false,error:'Test failure'}:{success:true,duplicate:payload.file_name==='duplicate.jpg'};
        } else result=backend.post(payload);
        await route.fulfill({contentType:'application/json',body:JSON.stringify(result)});
      });
      await page.goto('https://studio.test/admin.html');
      await page.locator('#gateToken').fill('admin-secret');await page.locator('#loginBtn').click();
      await page.getByRole('button',{name:'Client Galleries',exact:true}).click();
      await page.getByRole('button',{name:'Modify Files',exact:true}).first().click();
      const input=names=>names.map(name=>({name,mimeType:'image/jpeg',buffer:photo}));
      await page.locator('#galleryUploadInput').setInputFiles(input(['new.jpg','duplicate.jpg']));
      await page.locator('#clientUploadButton').click();
      await page.locator('#galleryUploadSummary').filter({hasText:'all 2 selected photos are saved'}).waitFor();
      assert.match(await page.locator('#galleryUploadSummary').innerText(),/1 newly uploaded; 1 already present; no upload errors/);
      assert(await page.locator('#lastGalleryUpload').isVisible());
      await page.locator('#galleryUploadInput').setInputFiles(input(['bad.jpg']));
      await page.locator('#clientUploadButton').click();
      await page.locator('#galleryUploadSummary').filter({hasText:'Upload finished with errors'}).waitFor();
      assert.equal(await page.locator('#galleryUploadSummary').getAttribute('class'),'msg error');
      assert.match(await page.locator('#lastGalleryUpload').innerText(),/1 failed/);
    });
  } finally {await browser.close();}
  process.exitCode=failures?1:0;
})().catch(error=>{console.error(error);process.exitCode=1;});
