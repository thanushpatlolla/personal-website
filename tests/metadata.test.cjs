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
  assert.ok(sitemap.includes('<lastmod>'+profile.dateModified+'</lastmod>'));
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
