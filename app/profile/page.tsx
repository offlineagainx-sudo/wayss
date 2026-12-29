'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import QuickCenter from '@/components/QuickCenter';
import DefaultAvatar from '@/components/DefaultAvatar';
import VideoPlayer from '@/components/VideoPlayer';
import {
  ArrowLeft, MoreHorizontal, ShieldCheck, Crown, Instagram, Youtube, Music2,
  Plus, Pencil, Share2, Heart, Play, Pause, SkipBack, SkipForward, Volume2,
  Grid3X3, Video, Bookmark, Camera, X, Check, Trash2, ExternalLink, Lock,
  MessageCircle, Eye, Upload, ImagePlus
} from 'lucide-react';

const db = supabase();
const MUSIC_PREFIX = '__wayss_profile_music__:';
const formatCount = (n:number) => n >= 1000000 ? (n/1000000).toFixed(1)+'M' : n >= 1000 ? (n/1000).toFixed(1)+'K' : String(n);
function resolveMusicLink(raw:string):{kind:'audio'|'embed'|'unsupported';url:string} {
  let parsed:URL;
  try { parsed=new URL(raw); } catch { return {kind:'unsupported',url:''}; }
  if(!['http:','https:'].includes(parsed.protocol)) return {kind:'unsupported',url:''};
  const path=parsed.pathname.toLowerCase();
  if(/\.(mp3|m4a|aac|wav|ogg|oga|opus)$/i.test(path)) return {kind:'audio',url:parsed.toString()};
  const host=parsed.hostname.replace(/^www\./,'').toLowerCase();
  if(host==='open.spotify.com'){
    const match=parsed.pathname.match(/^\/(track|episode|playlist|album)\/([a-zA-Z0-9]+)/);
    if(match)return {kind:'embed',url:'https://open.spotify.com/embed/'+match[1]+'/'+match[2]+'?utm_source=generator'};
  }
  if(host==='youtu.be'||host.endsWith('youtube.com')){
    const id=host==='youtu.be'?parsed.pathname.split('/').filter(Boolean)[0]:(parsed.searchParams.get('v')||parsed.pathname.match(/\/(?:shorts|embed)\/([^/?]+)/)?.[1]);
    if(id)return {kind:'embed',url:'https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1'};
  }
  if(host==='soundcloud.com'||host.endsWith('.soundcloud.com')){
    return {kind:'embed',url:'https://w.soundcloud.com/player/?url='+encodeURIComponent(parsed.toString())+'&auto_play=false&hide_related=true&show_comments=false&visual=true'};
  }
  return {kind:'unsupported',url:''};
}

const platformIcon = (title:string) => {
  const key = title.toLowerCase();
  if (key.includes('instagram')) return Instagram;
  if (key.includes('youtube')) return Youtube;
  if (key.includes('spotify') || key.includes('music')) return Music2;
  return ExternalLink;
};

export default function ProfilePage() {
  const router = useRouter();
  const [session,setSession] = useState<any>(null);
  const [profile,setProfile] = useState<any>(null);
  const [links,setLinks] = useState<any[]>([]);
  const [posts,setPosts] = useState<any[]>([]);
  const [saved,setSaved] = useState<any[]>([]);
  const [tab,setTab] = useState<'posts'|'videos'|'saved'>('posts');
  const [counts,setCounts] = useState({posts:0,followers:0,following:0});
  const [busy,setBusy] = useState(true);
  const [notice,setNotice] = useState('');
  const [editOpen,setEditOpen] = useState(false);
  const [linkOpen,setLinkOpen] = useState(false);
  const [musicOpen,setMusicOpen] = useState(false);
  const [musicLinkForm,setMusicLinkForm] = useState({title:'',artist:'',url:''});
  const [uploadProgress,setUploadProgress] = useState<number|null>(null);
  const [menuOpen,setMenuOpen] = useState(false);
  const [connectionsOpen,setConnectionsOpen] = useState<'followers'|'following'|null>(null);
  const [connections,setConnections] = useState<any[]>([]);
  const [connectionBusy,setConnectionBusy] = useState(false);
  const [form,setForm] = useState({display_name:'',username:'',bio:'',identity_line:''});
  const [linkForm,setLinkForm] = useState({title:'Instagram',url:''});
  const [editingLinkId,setEditingLinkId] = useState<string|null>(null);
  const [music,setMusic] = useState<any>(null);
  const [musicUrl,setMusicUrl] = useState('');
  const [musicEmbed,setMusicEmbed] = useState('');
  const [musicSourceUrl,setMusicSourceUrl] = useState('');
  const [playing,setPlaying] = useState(false);
  const [musicBusy,setMusicBusy] = useState(false);
  const [likedMusic,setLikedMusic] = useState(false);
  const [progress,setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement|null>(null);
  const avatarInput = useRef<HTMLInputElement|null>(null);
  const musicInput = useRef<HTMLInputElement|null>(null);

  const load = useCallback(async (userId:string) => {
    setBusy(true);
    const [p, l, postRows, postCount, followers, following, savedRows] = await Promise.all([
      db.from('profiles').select('*').eq('id',userId).maybeSingle(),
      db.from('profile_links').select('*').eq('user_id',userId).order('sort_order'),
      db.from('posts').select('id,content,media_url,media_type,post_type,created_at,likes(user_id)').eq('user_id',userId).eq('visibility','public').order('created_at',{ascending:false}).limit(60),
      db.from('posts').select('id',{count:'exact',head:true}).eq('user_id',userId),
      db.from('follows').select('follower_id',{count:'exact',head:true}).eq('following_id',userId).eq('status','accepted'),
      db.from('follows').select('following_id',{count:'exact',head:true}).eq('follower_id',userId).eq('status','accepted'),
      db.from('saved_posts').select('post_id,posts(id,content,media_url,media_type,post_type,created_at,likes(user_id))').eq('user_id',userId).order('created_at',{ascending:false}).limit(60)
    ]);
    if (p.error || !p.data) { setNotice(p.error?.message || 'Profile could not be loaded.'); setBusy(false); return; }
    setProfile(p.data);
    setForm({display_name:p.data.display_name||'',username:p.data.username||'',bio:p.data.bio||'',identity_line:p.data.identity_line||''});
    const allLinks=l.data||[];
    setLinks(allLinks.filter((x:any)=>!String(x.title||'').startsWith(MUSIC_PREFIX)));
    const track=allLinks.find((x:any)=>String(x.title||'').startsWith(MUSIC_PREFIX));
    if(track){
      const raw=String(track.title).slice(MUSIC_PREFIX.length);
      const isExternal=track.url.startsWith('http://')||track.url.startsWith('https://');
      const resolved=isExternal?resolveMusicLink(track.url):{kind:'audio' as const,url:''};
      const {data:signed}=isExternal?{data:null}:await db.storage.from('wayss-media').createSignedUrl(track.url,60*60*24*6);
      setMusic({id:track.id,title:raw||'Profile track',artist:p.data.display_name||p.data.username,artwork:p.data.avatar_url||'',path:track.url});
      setMusicUrl(isExternal&&resolved.kind==='audio'?resolved.url:(signed?.signedUrl||''));
      setMusicEmbed(isExternal&&resolved.kind==='embed'?resolved.url:'');
      setMusicSourceUrl(isExternal&&resolved.kind==='embed'?track.url:'');
    } else { setMusic(null); setMusicUrl(''); setMusicEmbed(''); setMusicSourceUrl(''); }
    setPosts(postRows.data||[]);
    setSaved((savedRows.data||[]).map((x:any)=>x.posts).filter(Boolean));
    setCounts({posts:postCount.count||0,followers:followers.count||0,following:following.count||0});
    setBusy(false);
  },[]);

  useEffect(()=>{
    let active=true;
    db.auth.getSession().then(({data}:any)=>{if(!active)return;setSession(data.session);if(data.session?.user?.id)void load(data.session.user.id);else setBusy(false);});
    const {data:{subscription}}=db.auth.onAuthStateChange((_event:string,next:any)=>{setSession(next);if(next?.user?.id)void load(next.user.id);else{setProfile(null);setBusy(false);}});
    return()=>{active=false;subscription.unsubscribe();};
  },[load]);

  useEffect(()=>{
    const audio=audioRef.current;
    if(!audio)return;
    const update=()=>setProgress(audio.duration?audio.currentTime/audio.duration*100:0);
    const ended=()=>setPlaying(false);
    audio.addEventListener('timeupdate',update);audio.addEventListener('ended',ended);
    return()=>{audio.removeEventListener('timeupdate',update);audio.removeEventListener('ended',ended);};
  },[musicUrl]);

  const visiblePosts=useMemo(()=>tab==='videos'?posts.filter((p:any)=>p.media_type==='video'||p.post_type==='flux'):tab==='saved'?saved:posts.filter((p:any)=>p.post_type!=='flux'),[posts,saved,tab]);

  async function saveProfile(){
    if(!profile)return;
    const username=form.username.trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{3,24}$/.test(username)){setNotice('Username must be 3–24 characters and use letters, numbers, dots or underscores.');return;}
    const {data:existing}=await db.from('profiles').select('id').eq('username',username).neq('id',profile.id).maybeSingle();
    if(existing){setNotice('That username is already taken.');return;}
    const {data,error}=await db.from('profiles').update({display_name:form.display_name.trim(),username,bio:form.bio.trim(),identity_line:form.identity_line.trim(),updated_at:new Date().toISOString()}).eq('id',profile.id).select('*').single();
    if(error){setNotice(error.message);return;}
    setProfile(data);setEditOpen(false);setNotice('Profile updated.');
    window.dispatchEvent(new Event('wayss-profile-updated'));
  }

  async function uploadImage(file?:File){
    if(!file||!profile)return;
    if(!file.type.startsWith('image/')){setNotice('Choose an image file.');return;}
    if(file.size>8*1024*1024){setNotice('Choose an image under 8 MB.');return;}
    const ext=file.name.split('.').pop()?.toLowerCase()||'jpg';
    const path=profile.id+'/avatar-'+Date.now()+'.'+ext;
    setUploadProgress(0);
    const {data:uploadTarget,error:targetError}=await db.storage.from('wayss-media').createSignedUploadUrl(path,{upsert:true});
    if(targetError||!uploadTarget){setUploadProgress(null);setNotice(targetError?.message||'Upload could not start.');return;}
    const uploadUrl=uploadTarget.signedUrl.startsWith('http')?uploadTarget.signedUrl:(process.env.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1'+uploadTarget.signedUrl);
    const uploadError=await new Promise<string|null>(resolve=>{const xhr=new XMLHttpRequest();xhr.open('POST',uploadUrl);xhr.setRequestHeader('Content-Type',file.type);xhr.upload.onprogress=e=>{if(e.lengthComputable)setUploadProgress(Math.round(e.loaded/e.total*100));};xhr.onload=()=>resolve(xhr.status>=200&&xhr.status<300?null:(xhr.responseText||'Upload failed.'));xhr.onerror=()=>resolve('Network error during upload.');xhr.send(file);});
    if(uploadError){setUploadProgress(null);setNotice(uploadError);return;}
    const {data:signed,error:signedError}=await db.storage.from('wayss-media').createSignedUrl(path,60*60*24*365);
    if(signedError||!signed?.signedUrl){setNotice(signedError?.message||'Image could not be prepared.');return;}
    const {data:updated,error}=await db.from('profiles').update({avatar_url:signed.signedUrl,updated_at:new Date().toISOString()}).eq('id',profile.id).select('*').single();
    if(error){setNotice(error.message);return;}
    setProfile(updated);setUploadProgress(null);setNotice('Profile photo updated.');
  }

  async function addLink(){
    if(!profile)return;
    let url=linkForm.url.trim();
    if(!url)return;
    if(!url.startsWith('http://')&&!url.startsWith('https://'))url='https://'+url;
    try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{setNotice('Enter a valid website URL.');return;}
    const query=editingLinkId?db.from('profile_links').update({title:linkForm.title,url}).eq('id',editingLinkId).eq('user_id',profile.id):db.from('profile_links').insert({user_id:profile.id,title:linkForm.title,url,sort_order:links.length});
    const {data,error}=await query.select('*').single();
    if(error){setNotice(error.message);return;}
    setLinks(v=>editingLinkId?v.map(x=>x.id===editingLinkId?data:x):[...v,data]);setLinkOpen(false);setEditingLinkId(null);setLinkForm({title:'Instagram',url:''});setNotice(editingLinkId?'Link updated.':'Link added.');
  }

  async function removeLink(id:string){
    const {error}=await db.from('profile_links').delete().eq('id',id).eq('user_id',profile.id);
    if(error)setNotice(error.message);else{setLinks(v=>v.filter(x=>x.id!==id));setNotice('Link removed.');}
  }

  async function addMusicLink(){
    if(!profile)return;
    const title=musicLinkForm.title.trim();let url=musicLinkForm.url.trim();
    if(!title||!url){setNotice('Add a song title and a playable audio URL.');return;}
    if(!url.startsWith('http://')&&!url.startsWith('https://'))url='https://'+url;
    try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{setNotice('Enter a valid audio URL.');return;}
    const resolved=resolveMusicLink(url);
    if(resolved.kind==='unsupported'){setNotice('Use a direct MP3/M4A/audio stream URL, or a supported Spotify, YouTube or SoundCloud track link.');return;}
    setMusicBusy(true);
    const {data:old}=await db.from('profile_links').select('id').eq('user_id',profile.id).like('title',MUSIC_PREFIX+'%').maybeSingle();
    const payload={user_id:profile.id,title:MUSIC_PREFIX+title,url,sort_order:9999};
    const saved=old?.id?await db.from('profile_links').update(payload).eq('id',old.id):await db.from('profile_links').insert(payload).select('id').single();
    if(saved.error){setMusicBusy(false);setNotice(saved.error.message);return;}
    setMusic({id:old?.id||saved.data?.id||'linked',title,artist:musicLinkForm.artist.trim()||profile.display_name||profile.username,artwork:profile.avatar_url||'',path:url});
    setMusicUrl(resolved.kind==='audio'?resolved.url:'');setMusicEmbed(resolved.kind==='embed'?resolved.url:'');setMusicSourceUrl(resolved.kind==='embed'?url:'');setPlaying(false);setMusicOpen(false);setMusicLinkForm({title:'',artist:'',url:''});setMusicBusy(false);setNotice('Profile music saved.');
  }

  async function uploadMusic(file?:File){
    if(!file||!profile)return;
    if(!file.type.startsWith('audio/')){setNotice('Choose an audio file.');return;}
    if(file.size>20*1024*1024){setNotice('Audio files must be under 20 MB.');return;}
    setMusicBusy(true);
    const path=profile.id+'/profile-music-'+Date.now()+'.'+(file.name.split('.').pop()||'mp3');
    setUploadProgress(0);
    const {data:uploadTarget,error:targetError}=await db.storage.from('wayss-media').createSignedUploadUrl(path,{upsert:true});
    if(targetError||!uploadTarget){setUploadProgress(null);setMusicBusy(false);setNotice(targetError?.message||'Upload could not start.');return;}
    const uploadUrl=uploadTarget.signedUrl.startsWith('http')?uploadTarget.signedUrl:(process.env.NEXT_PUBLIC_SUPABASE_URL+'/storage/v1'+uploadTarget.signedUrl);
    const uploadError=await new Promise<string|null>(resolve=>{const xhr=new XMLHttpRequest();xhr.open('POST',uploadUrl);xhr.setRequestHeader('Content-Type',file.type);xhr.upload.onprogress=e=>{if(e.lengthComputable)setUploadProgress(Math.round(e.loaded/e.total*100));};xhr.onload=()=>resolve(xhr.status>=200&&xhr.status<300?null:(xhr.responseText||'Upload failed.'));xhr.onerror=()=>resolve('Network error during upload.');xhr.send(file);});
    if(uploadError){setUploadProgress(null);setMusicBusy(false);setNotice(uploadError);return;}
    const {data:old}=await db.from('profile_links').select('id,url').eq('user_id',profile.id).like('title',MUSIC_PREFIX+'%').maybeSingle();
    const payload={user_id:profile.id,title:MUSIC_PREFIX+file.name.replace(/\.[^.]+$/,''),url:path,sort_order:9999};
    const saved=old?.id?await db.from('profile_links').update(payload).eq('id',old.id):await db.from('profile_links').insert(payload);
    if(saved.error){setMusicBusy(false);setNotice(saved.error.message);return;}
    const {data:signed}=await db.storage.from('wayss-media').createSignedUrl(path,60*60*24*6);
    setMusic({id:old?.id||'new',title:file.name.replace(/\.[^.]+$/,''),artist:profile.display_name||profile.username,artwork:profile.avatar_url||'',path});
    setMusicUrl(signed?.signedUrl||'');setMusicEmbed('');setMusicSourceUrl('');setPlaying(false);setMusicBusy(false);setUploadProgress(null);setNotice('Profile music updated.');
  }

  async function toggleMusic(){
    const audio=audioRef.current;if(!audio||!musicUrl){setNotice('Add an audio file to play your profile music.');return;}
    if(audio.paused){try{await audio.play();setPlaying(true);}catch{setNotice('This audio file could not be played. Try another file.');}}else{audio.pause();setPlaying(false);}
  }

  async function openConnections(kind:'followers'|'following'){
    setConnectionsOpen(kind);setConnectionBusy(true);
    const {data,error}=await db.rpc('get_profile_connections',{target_id:profile.id,connection_type:kind});
    if(error)setNotice(error.message);setConnections(data||[]);setConnectionBusy(false);
  }

  async function shareProfile(){
    const url=window.location.origin+'/u/'+profile.username;
    try{if(navigator.share)await navigator.share({title:profile.display_name||profile.username,url});else{await navigator.clipboard.writeText(url);setNotice('Profile link copied.');}}catch{}
  }

  async function deletePost(post:any){
    if(!window.confirm('Delete this post? This cannot be undone.'))return;
    const {error}=await db.from('posts').delete().eq('id',post.id).eq('user_id',profile.id);
    if(error)setNotice(error.message);else{setPosts(v=>v.filter(x=>x.id!==post.id));setCounts(v=>({...v,posts:Math.max(0,v.posts-1)}));setNotice('Post deleted.');}
  }

  if(!session&&!busy)return <main className="feature-shell"><div className="profile-auth"><h2>Log in to view your profile</h2><button className="primary" onClick={()=>router.push('/')}>Go to WAYSS</button></div></main>;
  if(busy||!profile)return <main className="feature-shell"><div className="profile-loading"><div className="profile-skeleton"/><div className="profile-skeleton short"/></div><QuickCenter/></main>;

  const isVerified=!!profile.is_verified;
  const isWayssVerified=!!profile.is_wayss_verified;
  return (
    <main className="feature-shell wayss-profile-v2">
      <header className="profile-v2-top">
        <button className="profile-back" onClick={()=>router.back()} aria-label="Go back"><ArrowLeft size={19}/></button>
        <div className="profile-v2-brand"><span className="brand-mark">W</span><b>WAYSS</b></div>
        <button className="profile-v2-more" onClick={()=>setMenuOpen(v=>!v)} aria-label="Profile options"><MoreHorizontal/></button>
        {menuOpen&&<div className="profile-v2-menu panel">
          <button onClick={()=>{setMenuOpen(false);setEditOpen(true);}}><Pencil size={15}/> Edit profile</button>
          <button onClick={()=>{setMenuOpen(false);void shareProfile();}}><Share2 size={15}/> Share profile</button>
          <button onClick={()=>{setMenuOpen(false);router.push('/settings');}}>Account settings</button>
        </div>}
      </header>

      <section className="profile-v2-wrap">
        <div className="profile-v2-hero">
          <div className="profile-v2-avatar-stage">
            <div className="profile-v2-avatar-ring">
              <div className="profile-v2-avatar" onClick={()=>avatarInput.current?.click()}>
                {profile.avatar_url?<img src={profile.avatar_url} alt="Profile"/>:<DefaultAvatar/>}
                <span className="profile-avatar-camera"><Camera size={13}/></span>
              </div>
              {(isWayssVerified||isVerified)&&<span className={'profile-v2-verified '+(isWayssVerified?'wayss':'blue')} aria-label={isWayssVerified?'WAYSS verified':'Verified'}>{isWayssVerified?'W✓':'✓'}</span>}
            </div>
          </div>
          <div className="profile-v2-intro">
            <div className="profile-v2-name-row">
              <div><h1>{profile.display_name||profile.username}</h1><p>@{profile.username}</p></div>
              <span className="profile-creator-pill"><Crown size={14}/> Creator</span>
            </div>
            {profile.bio&&<p className="profile-v2-bio">{profile.bio}</p>}
            {profile.identity_line&&<p className="profile-v2-category">{profile.identity_line}</p>}
          </div>
        </div>

        <div className="profile-v2-stats">
          <button onClick={()=>setTab('posts')}><b>{formatCount(counts.posts)}</b><span>Posts</span></button>
          <button onClick={()=>void openConnections('followers')}><b>{formatCount(counts.followers)}</b><span>Followers</span></button>
          <button onClick={()=>void openConnections('following')}><b>{formatCount(counts.following)}</b><span>Following</span></button>
        </div>

        <div className="profile-v2-actions">
          <button className="profile-v2-edit" onClick={()=>setEditOpen(true)}><Pencil size={17}/> Edit Profile</button>
          <button className="profile-v2-share" onClick={()=>void shareProfile()}><Share2 size={18}/> Share Profile</button>
        </div>

        <div className="profile-v2-socials">
          {links.map(link=>{const Icon=platformIcon(link.title);return <a key={link.id} href={link.url} target="_blank" rel="noreferrer" aria-label={link.title} title={link.title}><Icon size={21}/></a>;})}
        </div>

        <section className="profile-v2-music">
          <div className="profile-music-art">
            {music?.artwork?<img src={music.artwork} alt="Track artwork"/>:<div className="profile-music-art-empty"><Music2 size={25}/></div>}
          </div>
          <div className="profile-music-main">
            <div className="profile-music-meta"><b>{music?.title||'Add profile music'}</b><span>{music?.artist||'Choose a song or add a music link'}</span></div>
            <div className={'profile-wave '+(playing?'is-playing':'')} aria-label={playing?'Music playing':'Music paused'}>{Array.from({length:34},(_,i)=><i key={i} style={{'--bar':String(8+(i*17%25))} as React.CSSProperties}/>)}</div><div className="profile-music-progress"><span style={{width:progress+'%'}}/></div>
            {musicEmbed&&<p className="profile-music-provider-note">This is a {musicSourceUrl.includes('spotify.com')?'Spotify':'YouTube / SoundCloud'} link. The provider does not allow WAYSS to stream the full track through its own player from a pasted URL.</p>}
          </div>
          <div className="profile-music-controls">
            <button disabled={!musicUrl} aria-label="Previous track" title="Previous track"><SkipBack size={18}/></button>
            <button className="profile-music-play" disabled={!musicUrl} onClick={()=>void toggleMusic()} aria-label={playing?'Pause':'Play'} title={musicUrl?(playing?'Pause':'Play'):'Upload audio or add a direct audio URL to play in WAYSS'}>{playing?<Pause size={20}/>:<Play size={20} fill="currentColor"/>}</button>
            <button disabled={!musicUrl} aria-label="Next track" title="Next track"><SkipForward size={18}/></button>
            {musicSourceUrl&&<a className="profile-music-provider-link" href={musicSourceUrl} target="_blank" rel="noreferrer" aria-label="Open original music link" title="Open original music link"><ExternalLink size={17}/></a>}
            <button onClick={()=>setMusicOpen(true)} aria-label="Music options" title="Music options"><MoreHorizontal size={18}/></button>
          </div>
          <input ref={musicInput} hidden type="file" accept="audio/*" onChange={e=>void uploadMusic(e.target.files?.[0])}/>
          {musicBusy&&<span className="profile-music-loading">Uploading…</span>}
          {musicUrl&&<audio ref={audioRef} src={musicUrl} preload="metadata" onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}/>}
        </section>

        <div className="profile-v2-tabs">
          <button className={tab==='posts'?'active':''} onClick={()=>setTab('posts')}><Grid3X3 size={19}/> Posts</button>
          <button className={tab==='videos'?'active':''} onClick={()=>setTab('videos')}><Video size={19}/> Videos</button>
          <button className={tab==='saved'?'active':''} onClick={()=>setTab('saved')}><Bookmark size={19}/> Saved</button>
        </div>

        {tab==='saved'&&<p className="profile-private-note"><Lock size={13}/> Only you can see saved posts.</p>}
        {visiblePosts.length===0?<div className="profile-v2-empty"><ImagePlus size={25}/><b>{tab==='posts'?'No posts yet':tab==='videos'?'No videos yet':'No saved posts yet'}</b><span>{tab==='posts'?'Your posts will appear here.':tab==='videos'?'Videos you share will appear here.':'Posts you save will appear here.'}</span>{tab==='posts'&&<button className="primary" onClick={()=>router.push('/create?type=post')}>Create a post</button>}</div>:
          <div className="profile-v2-grid">{visiblePosts.map((post:any)=><article className="profile-v2-post" key={post.id} onClick={()=>router.push(post.post_type==='flux'?'/flux':'/')} role="button" tabIndex={0}>
            {post.media_url?(post.media_type==='video'?<video src={post.media_url} muted playsInline preload="metadata"/>:<img src={post.media_url} alt={post.content||'Post'}/>):<div className="profile-post-text">{post.content||'Post'}</div>}
            {post.media_type==='video'&&<span className="profile-post-video"><Play size={16} fill="currentColor"/></span>}
            <div className="profile-post-overlay"><span><Eye size={13}/> {formatCount(post.views_count||0)}</span><span><Heart size={13}/> {formatCount(post.likes?.length||0)}</span></div>
            <button className="profile-post-menu" onClick={e=>{e.stopPropagation();void deletePost(post);}} aria-label="Post options"><MoreHorizontal size={18}/></button>
          </article>)}</div>}
      </section>

      {notice&&<button className="profile-v2-toast" onClick={()=>setNotice('')}>{notice}<X size={14}/></button>}
      <input ref={avatarInput} hidden type="file" accept="image/*" onChange={e=>void uploadImage(e.target.files?.[0])}/>

      {uploadProgress!==null&&<div className="profile-upload-status" role="status"><div><b>Uploading</b><strong>{uploadProgress}%</strong></div><div className="profile-upload-track"><span style={{width:uploadProgress+'%'}}/></div><small>Keep WAYSS open until the upload finishes.</small></div>}

      {editOpen&&<div className="modal-backdrop" onClick={()=>setEditOpen(false)}><section className="modal-card profile-v2-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setEditOpen(false)}><X/></button><p className="eyebrow">YOUR PROFILE</p><h2>Edit profile</h2><label>Display name<input value={form.display_name} maxLength={60} onChange={e=>setForm(v=>({...v,display_name:e.target.value}))}/></label><label>Username<input value={form.username} maxLength={24} onChange={e=>setForm(v=>({...v,username:e.target.value}))}/></label><label>Bio<textarea value={form.bio} maxLength={180} onChange={e=>setForm(v=>({...v,bio:e.target.value}))}/></label><label>Category / identity line<input value={form.identity_line} maxLength={80} onChange={e=>setForm(v=>({...v,identity_line:e.target.value}))}/></label><div className="profile-edit-links"><div className="profile-edit-links-head"><b>Social links</b><button type="button" onClick={()=>{setEditingLinkId(null);setLinkForm({title:'Instagram',url:''});setLinkOpen(true)}}><Plus size={14}/> Add link</button></div>{links.length===0?<small>No links added yet.</small>:links.map(link=><div className="profile-edit-link-row" key={link.id}><span>{link.title}<small>{link.url}</small></span><div><button type="button" onClick={()=>{setEditingLinkId(link.id);setLinkForm({title:link.title,url:link.url});setLinkOpen(true)}} aria-label={'Edit '+link.title}><Pencil size={15}/></button><button type="button" onClick={()=>void removeLink(link.id)} aria-label={'Remove '+link.title}><Trash2 size={15}/></button></div></div>)}</div><button className="primary" onClick={()=>void saveProfile()}><Check size={16}/> Save changes</button></section></div>}

      {musicOpen&&<div className="modal-backdrop" onClick={()=>setMusicOpen(false)}><section className="modal-card profile-v2-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setMusicOpen(false)}><X/></button><p className="eyebrow">PROFILE MUSIC</p><h2>Add or change music</h2><button className="secondary-action" type="button" onClick={()=>{setMusicOpen(false);musicInput.current?.click()}}><Upload size={16}/> Upload audio from device</button><label>Song title<input value={musicLinkForm.title} onChange={e=>setMusicLinkForm(v=>({...v,title:e.target.value}))} placeholder="Song title"/></label><label>Artist<input value={musicLinkForm.artist} onChange={e=>setMusicLinkForm(v=>({...v,artist:e.target.value}))} placeholder="Artist name"/></label><label>Song link or direct audio URL<input value={musicLinkForm.url} onChange={e=>setMusicLinkForm(v=>({...v,url:e.target.value}))} placeholder="Spotify, YouTube, SoundCloud or .mp3 URL"/></label><p className="muted">Spotify and YouTube links can be saved and opened at the provider. To play directly inside WAYSS with these controls, upload an audio file or use a direct MP3/M4A/audio-stream URL. Pasted Spotify/YouTube links cannot be converted into unrestricted full-track audio.</p><button className="primary" onClick={()=>void addMusicLink()}>Save music</button></section></div>}

      {linkOpen&&<div className="modal-backdrop" onClick={()=>setLinkOpen(false)}><section className="modal-card profile-v2-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setLinkOpen(false)}><X/></button><p className="eyebrow">SOCIAL LINKS</p><h2>{editingLinkId?'Edit link':'Add a link'}</h2><label>Platform<select value={linkForm.title} onChange={e=>setLinkForm(v=>({...v,title:e.target.value}))}><option>Instagram</option><option>YouTube</option><option>Spotify</option><option>Website</option></select></label><label>URL<input value={linkForm.url} onChange={e=>setLinkForm(v=>({...v,url:e.target.value}))} placeholder="https://…"/></label><button className="primary" onClick={()=>void addLink()}>{editingLinkId?'Update link':'Save link'}</button></section></div>}

      {connectionsOpen&&<div className="modal-backdrop" onClick={()=>setConnectionsOpen(null)}><section className="modal-card profile-v2-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setConnectionsOpen(null)}><X/></button><h2>{connectionsOpen==='followers'?'Followers':'Following'}</h2>{connectionBusy?<p className="muted">Loading…</p>:connections.length===0?<p className="muted">No accounts to show.</p>:connections.map((person:any)=><button className="profile-connection-row" key={person.id} onClick={()=>{setConnectionsOpen(null);router.push('/u/'+person.username)}}>{person.avatar_url?<img src={person.avatar_url} alt=""/>:<DefaultAvatar/>}<span><b>{person.display_name||person.username}</b><small>@{person.username}</small></span></button>)}</section></div>}

      <QuickCenter/>
    </main>
  );
}
