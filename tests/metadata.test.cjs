const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const html=read('index.html');
const profile=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const fallback=[...html.matchAll(/<noscript>([\s\S]*?)<\/noscript>/g)].map(m=>m[1]).join('');

test('sitemap describes the canonical profile and its latest revision',()=>{
  const sitemap=read('sitemap.xml');
  assert.ok(html.includes('rel="canonical" href="'+profile.url+'"'));
  assert.ok(sitemap.includes('<loc>'+profile.url+'</loc>'));
  // ProfilePage requires a timestamp. The sitemap may use a UTC calendar date.
  for(const value of [profile.dateCreated,profile.dateModified]){
    assert.match(value,/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/);
    assert.ok(Number.isFinite(Date.parse(value)));
  }
  assert.ok(Date.parse(profile.dateModified)>=Date.parse(profile.dateCreated));
  const modifiedDay=new Date(profile.dateModified).toISOString().slice(0,10);
  const lastmod=sitemap.match(/<lastmod>([^<]+)<\/lastmod>/)[1];
  assert.ok(Date.parse(lastmod)>=Date.parse(modifiedDay));
});

test('the playlist and no-script track list agree with the player',()=>{
  const playlist=profile.hasPart.find(part=>part['@type']==='MusicPlaylist');
  const player=[...read('music.js').matchAll(/title:['"](.+?)['"],artist:'([^']+)'/g)];
  assert.equal(playlist.numTracks,player.length);
  assert.equal(playlist.track.length,player.length);
  for(const [,title,artist] of player){
    const song=playlist.track.find(track=>track.name===title);
    assert.ok(song,title);
    for(const credit of song.byArtist)assert.ok(artist.includes(credit.name));
    assert.ok(fallback.replaceAll('&amp;','&').includes(title+' — '+artist));
  }
});

test('photo descriptions link to local assets without loading them up front',()=>{
  for(const photo of profile.image){
    const src=new URL(photo.contentUrl).pathname;
    assert.ok(fs.existsSync(path.join(__dirname,'..',src)),src);
    assert.ok(fallback.includes('href="'+src+'">'+photo.description+'</a>'));
  }
});

test('the search, person and social descriptions share the three interests in the visible bio',()=>{
  const bio=html.match(/<div class="bio">\s*<p>([^<]+)<\/p>/)[1];
  const description=html.match(/<meta name="description" content="([^"]+)"/)[1];
  const interests=bio.split("I'm thinking about ")[1];
  assert.ok(interests && description.includes(interests));
  assert.ok(html.includes('<meta property="og:description" content="'+description+'">'));
  assert.ok(html.includes('<meta name="twitter:description" content="'+description+'">'));
  assert.equal(profile.mainEntity.description,description);
});

test('the sampler description names the current loop in both text and structured data',()=>{
  const sampler=profile.hasPart.find(part=>part['@type']==='WebApplication');
  const loop=read('patterns.js').match(/export const exampleName='([^']+)'/)[1];
  assert.ok(sampler.description.includes(loop));
  assert.ok(fallback.replaceAll(/<\/?em>/g,'').includes(sampler.description));
});
