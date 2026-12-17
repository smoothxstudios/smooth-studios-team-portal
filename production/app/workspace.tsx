"use client";

import { StudioSwitcher } from "@/components/studio-switcher";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Camera, Clapperboard, Eye, Plus, LayoutGrid, List, SlidersHorizontal, ArrowUp, ArrowDown, ImagePlus, Image as ImageIcon, Copy, Trash2, MoreHorizontal, Pencil, Check, Clock3, Film, MapPin, X, Upload, ChevronRight, ChevronDown, Loader2, Search, FolderOpen, CheckCheck, CalendarDays, Expand, LayoutDashboard, Users, FileText, Wallet, Link2, Settings, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Sidebar, SidebarProvider, SidebarHeader, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyMedia } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import {request,errorText,Choice,FormField,RequestFailure} from "@/components/production-ui";
import {uploadReference} from "@/lib/uploads";
import {placeShotAtNumber} from "@/lib/shot-order";
import type {ProjectChange,MergeChoices} from '@/lib/project-merge';
import {ProjectDraftProvider,useProjectDraft,useOpenDrafts,ConflictReview,type PendingReview} from '@/components/project-collaboration';
import {ProductionToolbar,ProductionRefresh,ThemeToggle} from '@/components/production-chrome';
import {ProductionDataRefreshProvider,useProductionRead,useProductionRefresh} from '@/components/production-data-refresh';
import {scrollToolbarToTop} from '@/lib/toolbar-navigation.mjs';
import {AccountActions,useAccount} from "@/components/accounts";
import {ProductionProjects,ProductionModules,SECTION_LABELS,type ProductionSection} from "@/components/production-panels";
import {productionOf,defaultProduction,hasModule,STAGES} from "@/lib/production";
import {ModulePicker,TeamPicker,DashboardSettings} from "@/components/project-options";
import {ExportDialog} from "@/components/project-export";
import { BASE_COLUMNS, DEFAULT_COLUMNS, FIELDS, GROUPS, PRIORITY, STATUS, blankProject, blankShot, exampleProject, summarize, timeLabel, uid, type Field, type Project, type ProjectSummary, type Reference, type Shot } from "@/lib/shot-list";

function Badge({value,kind="status"}:{value:string;kind?:string}){return <span className={"tag "+kind+" "+value.toLowerCase().replaceAll(" ","-")}>{kind==="status"&&value==="Complete"?<Check size={12}/>:null}{value}</span>;}
function ReferenceImage({image,className=""}:{image:Reference;className?:string}){
  const {user}=useAccount(),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{setFailed(false);setRetry(0);},[image.id,user?.id]);
  useEffect(()=>{if(failed&&retry===0){const timer=setTimeout(()=>{setRetry(1);setFailed(false);},1000);return()=>clearTimeout(timer);}},[failed,retry]);
  const url="/api/images/"+image.id+"?account="+encodeURIComponent(user?.id||'__signed_out__')+(className==='expanded-image'?'':'&preview=1')+(retry?'&retry=1':'');
  return failed?<span className={"image-failed "+className}><ImageIcon size={22}/>Image unavailable</span>:<img src={url} alt={image.caption||image.name} className={className} loading={className==='expanded-image'?'eager':'lazy'} decoding="async" onError={()=>setFailed(true)}/>;
}

export default function Workspace(){return <ProductionDataRefreshProvider><ProjectDraftProvider><SidebarProvider style={{"--sidebar-width":"256px"} as React.CSSProperties}><ShotWorkspace/><Toaster richColors position="bottom-right"/></SidebarProvider></ProjectDraftProvider></ProductionDataRefreshProvider>;}

function ShotWorkspace(){
  const [project,setProject]=useState<Project|null>(null),[projects,setProjects]=useState<ProjectSummary[]>([]);
  const {user}=useAccount();const [section,setSection]=useState<ProductionSection>("projects");
  const [loading,setLoading]=useState(true),[loadError,setLoadError]=useState(""),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState("");
  const [view,setView]=useState("table"),[scene,setScene]=useState("All scenes"),[status,setStatus]=useState("All statuses"),[priority,setPriority]=useState("All priorities"),[location,setLocation]=useState("All locations"),[query,setQuery]=useState(""),[sort,setSort]=useState("Story order");
  const [exportScope,setExportScope]=useState<"current"|"all"|null>(null),[showFilters,setShowFilters]=useState(false);
  const [editor,setEditor]=useState<{shot:Shot;tab:string;base:Project}|null>(null),[customize,setCustomize]=useState(false),[projectDialog,setProjectDialog]=useState<"new"|"edit"|"copy"|null>(null);
  const [confirm,setConfirm]=useState<{title:string;description:string;action:()=>Promise<void>}|null>(null);
  const canEdit=!!user?.admin||project?.canEdit===true;
  const canManage=!!user?.admin||project?.canManage===true;
  const locked=useRef(false);const requestSeq=useRef(0),mutationSeq=useRef(0);const {setOpenMobile,openMobile}=useSidebar();
  const toolbarScroll=useRef<ReturnType<typeof scrollToolbarToTop>|null>(null);
  const [toolbarRefresh,setToolbarRefresh]=useState<{id:number;arrival:Promise<boolean>}|null>(null),[quietRefresh,setQuietRefresh]=useState(0);
  const refreshData=useProductionRefresh();
  useEffect(()=>()=>{toolbarScroll.current?.cancel();++requestSeq.current;},[]);
  const projectRef=useRef<Project|null>(null),snapshots=useRef(new Map<string,Project>()),pendingRemote=useRef<Project|null>(null);
  const [remoteWaiting,setRemoteWaiting]=useState(false),[syncProblem,setSyncProblem]=useState(''),[review,setReview]=useState<PendingReview|null>(null);
  const reviewRef=useRef<PendingReview|null>(null),drafts=useOpenDrafts(),draftsRef=useRef(drafts);draftsRef.current=drafts;
  useProjectDraft(!!confirm);
  const adoptProject=useCallback((p:Project)=>{
    projectRef.current=p;setProject(p);snapshots.current.set(p.id+':'+p.revision,p);
    if(snapshots.current.size>20)snapshots.current.delete(snapshots.current.keys().next().value!);
    if(!pendingRemote.current||pendingRemote.current.revision<=p.revision){pendingRemote.current=null;setRemoteWaiting(false);}
    setProjects(previous=>[summarize(p),...previous.filter(item=>item.id!==p.id)]);
  },[]);
  function finishReview(choices:MergeChoices|null){reviewRef.current?.resolve(choices);reviewRef.current=null;setReview(null);}
  useEffect(()=>()=>{reviewRef.current?.resolve(null);},[]);
  const clearOpenProject=useCallback(()=>{
    toolbarScroll.current?.cancel();toolbarScroll.current=null;
    ++requestSeq.current;reviewRef.current?.resolve(null);reviewRef.current=null;setReview(null);projectRef.current=null;snapshots.current.clear();pendingRemote.current=null;setRemoteWaiting(false);setSyncProblem('');setProject(null);setEditor(null);setCustomize(false);setProjectDialog(null);setExportScope(null);setConfirm(null);setSection("projects");setSaveError("");setLoadError("");setLoading(false);
  },[]);

  const loadProject=useCallback(async(id?:string)=>{
    if(!user)return;
    const seq=++requestSeq.current;setLoading(true);setLoadError("");setSaveError("");
    try{
      const list=id?null:await request<{projects:ProjectSummary[]}>("/api/projects");
      const p=id?(await request<{project:Project}>("/api/projects/"+id)).project:user.admin&&!list?.projects.length?exampleProject():null;
      if(seq!==requestSeq.current)return;setEditor(null);setCustomize(false);setProjectDialog(null);
      pendingRemote.current=null;setRemoteWaiting(false);setSyncProblem('');
      if(list)setProjects(list.projects);
      if(p)adoptProject(p);else{projectRef.current=null;setProject(null);}
      setScene("All scenes");setStatus("All statuses");setPriority("All priorities");setLocation("All locations");setQuery("");if(!p)setSection("projects");
    }catch(e){if(seq===requestSeq.current){if(e instanceof RequestFailure&&[401,403,404].includes(e.status)){clearOpenProject();setProjects(previous=>e.status===404?previous.filter(p=>p.id!==id):[]);if(e.status===404)toast.info("This production is no longer available to your account.");}else setLoadError(errorText(e));}}finally{if(seq===requestSeq.current)setLoading(false);}
  },[adoptProject,clearOpenProject,user?.id,user?.admin]);
  useEffect(()=>{loadProject();},[loadProject]);
  useEffect(()=>{
    if(drafts===0&&!locked.current&&pendingRemote.current){const next=pendingRemote.current;if(next.id===projectRef.current?.id&&next.revision>projectRef.current.revision)adoptProject(next);else{pendingRemote.current=null;setRemoteWaiting(false);}}
  },[drafts,adoptProject]);
  useEffect(()=>{
    if(!project?.revision)return;
    const id=project.id;let stopped=false,pending=false;
    async function sync(){
      if(stopped||pending||locked.current||document.visibilityState==='hidden'||projectRef.current?.id!==id)return;
      pending=true;const seq=requestSeq.current;
      try{
        const revision=pendingRemote.current?.id===id?pendingRemote.current.revision:projectRef.current.revision;
        const result=await request<{project?:Project;unchanged?:boolean}>('/api/projects/'+id+'?since='+revision);
        if(stopped||seq!==requestSeq.current||projectRef.current?.id!==id||locked.current)return;
        setSyncProblem('');
        if(result.project&&result.project.revision>projectRef.current.revision){
          if(draftsRef.current){if(!pendingRemote.current||result.project.revision>pendingRemote.current.revision)pendingRemote.current=result.project;setRemoteWaiting(true);}
          else adoptProject(result.project);
        }
      }catch(e){if(!stopped&&seq===requestSeq.current){if(e instanceof RequestFailure&&[401,403,404].includes(e.status)){clearOpenProject();setProjects(previous=>e.status===404?previous.filter(p=>p.id!==id):[]);toast.info('Your access to this production has changed.');}else setSyncProblem('Reconnecting to team updates…');}}
      finally{pending=false;}
    }
    const timer=window.setInterval(sync,6000);window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);
    return()=>{stopped=true;window.clearInterval(timer);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync);};
  },[project?.id,!!project?.revision,adoptProject,clearOpenProject]);
  useEffect(()=>{
    if(!user||user.admin)return;
    let stopped=false,pending=false;
    let knownIds=new Set(projects.map(p=>p.id));
    async function refreshAccess(){
      if(pending||document.visibilityState==="hidden")return;
      pending=true;const seq=requestSeq.current;
      try{
        const result=await request<{projects:ProjectSummary[]}>("/api/projects");
        if(stopped||seq!==requestSeq.current)return;
        const nextIds=new Set(result.projects.map(p=>p.id));
        if([...knownIds].some(id=>!nextIds.has(id)))setExportScope(null);
        knownIds=nextIds;setProjects(result.projects);
        if(project&&!nextIds.has(project.id)){clearOpenProject();toast.info("Your access to this production has changed.");}
      }catch(e){if(!stopped&&seq===requestSeq.current&&e instanceof RequestFailure&&[401,403].includes(e.status)){clearOpenProject();setProjects([]);}}
      finally{pending=false;}
    }
    const timer=window.setInterval(refreshAccess,30000);
    window.addEventListener("focus",refreshAccess);document.addEventListener("visibilitychange",refreshAccess);
    return()=>{stopped=true;window.clearInterval(timer);window.removeEventListener("focus",refreshAccess);document.removeEventListener("visibilitychange",refreshAccess);};
  },[user?.id,user?.admin,project?.id,clearOpenProject]);
  // Read in place: opening a project again would reset filters and close drafts.
  const refreshWorkspace=useCallback(async()=>{
    if(locked.current)return true;
    const seq=requestSeq.current,mutation=mutationSeq.current,active=projectRef.current;
    try{
      const [list,result]=await Promise.all([
        request<{projects:ProjectSummary[]}>('/api/projects'),
        active?.revision?request<{project?:Project;unchanged?:boolean}>('/api/projects/'+active.id+'?since='+active.revision):Promise.resolve(null),
      ]);
      if(seq!==requestSeq.current||mutation!==mutationSeq.current||locked.current)return true;
      const current=projectRef.current;
      if(current?.id!==active?.id)return true;
      if(current?.revision&&!list.projects.some(p=>p.id===current.id)){
        clearOpenProject();setProjects(list.projects);toast.info('Your access to this production has changed.');return true;
      }
      setProjects(list.projects.map(p=>current?.id===p.id&&(current.updatedAt||0)>p.updatedAt?summarize(current):p));
      if(result?.project&&current?.id===result.project.id&&result.project.revision>current.revision){
        if(draftsRef.current){if(!pendingRemote.current||result.project.revision>pendingRemote.current.revision)pendingRemote.current=result.project;setRemoteWaiting(true);}
        else adoptProject(result.project);
      }
      setSyncProblem('');setLoadError('');return true;
    }catch(e){
      if(seq!==requestSeq.current||mutation!==mutationSeq.current)return true;
      if(e instanceof RequestFailure&&[401,403,404].includes(e.status)){
        clearOpenProject();setProjects(previous=>e.status===404?previous.filter(p=>p.id!==active?.id):[]);
      }else setSyncProblem('Couldn’t update productions. Pull again to retry.');
      return false;
    }
  },[adoptProject,clearOpenProject]);
  useProductionRead(refreshWorkspace,!!user,user?.id);
  async function persist(p:Project,message?:string,teamAccountIds?:string[],shotId?:string,editBase?:Project){
    if(!user||(p.revision>0&&!user.admin&&p.canEdit!==true)){toast.error("You no longer have permission to edit this production.");return false;}
    if(locked.current)return false;locked.current=true;++mutationSeq.current;setSaving(true);setSaveError("");const seq=requestSeq.current;
    try{
      let result:{project:Project};
      if(p.revision){
        const base=editBase||snapshots.current.get(p.id+':'+p.revision);
        if(!base)throw new Error('The starting version of this draft is unavailable. Keep your draft open and try again.');
        const change:ProjectChange={base,project:p,shotId};
        while(true){
          try{result=await request<{project:Project}>('/api/projects/'+p.id,'PATCH',change);break;}
          catch(e){
            if(seq!==requestSeq.current)return false;
            if(!(e instanceof RequestFailure)||e.status!==409||!e.details?.conflicts?.length||!e.details?.project)throw e;
            const choices=await new Promise<MergeChoices|null>(resolve=>{const next={conflicts:e.details.conflicts,resolve,token:crypto.randomUUID()};reviewRef.current=next;setReview(next);});
            if(!choices||seq!==requestSeq.current)return false;
            change.choices=choices;change.reviewRevision=e.details.project.revision;
          }
        }
      }else result=await request<{project:Project}>('/api/projects','POST',teamAccountIds?{...p,teamAccountIds}:p);
      if(seq!==requestSeq.current)return false;
      adoptProject(result.project);setSyncProblem('');
      if(message)toast.success(message);return true;
    }catch(e){if(seq!==requestSeq.current)return false;if(e instanceof RequestFailure&&e.status===404){clearOpenProject();setProjects(prev=>prev.filter(x=>x.id!==p.id));toast.error("This production is no longer available to your account.");}else{setSaveError(errorText(e));toast.error(errorText(e));}return false;}
    finally{locked.current=false;setSaving(false);}
  }
  async function saveShot(shot:Shot){
    const base=editor?.base||project;if(!base)return false;
    try{
      // Validate locally, then apply the move to the latest shared sequence on the server.
      const checked=placeShotAtNumber(base.shots,shot);
      const shots=base.revision?(base.shots.some(s=>s.id===shot.id)?base.shots.map(s=>s.id===shot.id?shot:s):[...base.shots,shot]):checked;
      return persist({...base,shots},'Shot saved',undefined,shot.id,base);
    }catch(e){toast.error(errorText(e));return false;}
  }
  function openShot(shot:Shot,tab="details"){if(project){setSaveError("");setEditor({shot:structuredClone(shot),tab,base:project});}}
  function addShot(){if(project&&canEdit)openShot(blankShot(project.shots,scene==="All scenes"?"1":scene));}
  function clearFilters(){setScene("All scenes");setStatus("All statuses");setPriority("All priorities");setLocation("All locations");setQuery("");}
  const allShots=project?.shots||[];
  const scenes=[...new Set(allShots.map(s=>s.scene))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  const locations=[...new Set(allShots.map(s=>s.values.location).filter(Boolean))].sort();
  const filtered=useMemo(()=>allShots.filter(s=>(scene==="All scenes"||s.scene===scene)&&(status==="All statuses"||s.status===status)&&(priority==="All priorities"||s.priority===priority)&&(location==="All locations"||s.values.location===location)&&(!query||[s.scene,s.number,s.description,...Object.values(s.values)].join(" ").toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>sort==="Shooting order"?a.order-b.order: a.scene.localeCompare(b.scene,undefined,{numeric:true})||a.number.localeCompare(b.number,undefined,{numeric:true})),[allShots,scene,status,priority,location,query,sort]);
  const completed=allShots.filter(s=>s.status==="Complete").length;
  const duration=allShots.filter(s=>s.status!=="Skipped").reduce((n,s)=>n+s.duration,0);
  const activeFilters=scene!=="All scenes"||status!=="All statuses"||priority!=="All priorities"||location!=="All locations"||!!query;
  const columns=project?.columns||DEFAULT_COLUMNS;const visibleFields=project?.fields.filter(f=>f.visible)||[];
  const listed=project&&!projects.some(p=>p.id===project.id)?[summarize(project),...projects]:projects;
  const projectSections=[["overview",LayoutDashboard],["shots",Clapperboard],["crew",Users],["files",FileText],["schedule",CalendarDays],["budget",Wallet]] as const;
  function navigate(next:ProductionSection){toolbarScroll.current?.cancel();toolbarScroll.current=null;setSection(next);setOpenMobile(false);window.scrollTo({top:0,left:0,behavior:'instant'});}
  const toolbarProject=!!project&&section!=="projects"&&section!=="settings";
  const toolbarActive=section==='shots'?(view==='storyboard'?'storyboard':'shots'):section;
  const toolbarItems=toolbarProject?[
    {key:'projects',label:'Projects',icon:FolderOpen},{key:'overview',label:'Overview',icon:LayoutDashboard},
    {key:'shots',label:'Shots',icon:List},{key:'storyboard',label:'Storyboard',icon:LayoutGrid},
  ]:[{key:'projects',label:'Projects',icon:FolderOpen},{key:'new',label:'New',icon:Plus},{key:'settings',label:'Settings',icon:Settings}];
  async function navigateToolbar(next:string){
    if(locked.current||loading||draftsRef.current)return;
    toolbarScroll.current?.cancel();
    if(next==='new'){toolbarScroll.current=null;setProjectDialog('new');return;}
    const movement=scrollToolbarToTop(window);toolbarScroll.current=movement;
    if(next===toolbarActive){
      setToolbarRefresh(previous=>({id:(previous?.id??0)+1,arrival:movement.finished}));
      await movement.finished;if(toolbarScroll.current===movement)toolbarScroll.current=null;return;
    }
    if(!await movement.finished||toolbarScroll.current!==movement)return;
    toolbarScroll.current=null;
    if(next==='storyboard'||next==='shots'){setView(next==='storyboard'?'storyboard':'table');navigate('shots');}
    else navigate(next as ProductionSection);
    setQuietRefresh(value=>value+1);
  }
  function openProduction(id:string){if(id!==project?.id||project.revision)loadProject(id);navigate("overview");}

  async function moveShot(shot:Shot,delta:number){
    if(!project)return;const ordered=[...project.shots].sort((a,b)=>a.order-b.order);const i=ordered.findIndex(s=>s.id===shot.id);const j=i+delta;if(j<0||j>=ordered.length)return;
    const moved={...shot,order:j+1};await persist({...project,shots:project.shots.map(s=>s.id===shot.id?moved:s)},'Shooting order updated',undefined,shot.id,project);
  }
  function duplicateShot(shot:Shot){if(!project)return;const fresh=blankShot(project.shots,shot.scene);openShot({...structuredClone(shot),id:fresh.id,number:fresh.number,order:fresh.order,status:"Planned",values:{...shot.values,takes:""}});}
  function deleteShot(shot:Shot){setConfirm({title:"Delete shot "+shot.scene+"."+shot.number+"?",description:"This removes the shot and its reference links from this project.",action:async()=>{if(project)await persist({...project,shots:project.shots.filter(s=>s.id!==shot.id)},"Shot deleted");}});}
  function ShotMenu({shot}:{shot:Shot}){if(!canEdit)return null;return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={"Actions for shot "+shot.scene+"."+shot.number} disabled={saving}><MoreHorizontal size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>openShot(shot)}><Pencil/>Edit shot</DropdownMenuItem><DropdownMenuItem onSelect={()=>duplicateShot(shot)}><Copy/>Duplicate shot</DropdownMenuItem><DropdownMenuItem onSelect={()=>moveShot(shot,-1)} disabled={shot.id===[...allShots].sort((a,b)=>a.order-b.order)[0]?.id}><ArrowUp/>Shoot earlier</DropdownMenuItem><DropdownMenuItem onSelect={()=>moveShot(shot,1)} disabled={shot.id===[...allShots].sort((a,b)=>b.order-a.order)[0]?.id}><ArrowDown/>Shoot later</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onSelect={()=>deleteShot(shot)}><Trash2/>Delete shot</DropdownMenuItem></DropdownMenuContent></DropdownMenu>;}
  function StatusControl({shot}:{shot:Shot}){if(!canEdit)return <Badge value={shot.status}/>;return <Choice value={shot.status} options={STATUS} label={"Status for shot "+shot.scene+"."+shot.number} onChange={v=>project&&persist({...project,shots:project.shots.map(s=>s.id===shot.id?{...s,status:v}:s)})} disabled={saving} className={"status-choice "+shot.status.toLowerCase().replaceAll(" ","-")}/>;}

  return <>
    <Sidebar className="studio-sidebar">
      <SidebarHeader className="brand" style={{justifyContent:"center",paddingBlock:14}}>
        <img src="/smooth-studios-logo.png" alt="Smooth Studios" style={{width:104,height:64,objectFit:"contain"}}/>
      </SidebarHeader>
      <SidebarContent>
        <StudioSwitcher current="production" />
        <SidebarGroup><SidebarGroupLabel>WORKSPACE</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton isActive={section==="projects"} className="main-nav" onClick={()=>navigate("projects")} disabled={saving}><LayoutDashboard/><span>{user?.admin?"All productions":"Your productions"}</span></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup>
        {project&&section!=="projects"&&section!=="settings"&&<SidebarGroup><SidebarGroupLabel>THIS PRODUCTION</SidebarGroupLabel><SidebarMenu>{projectSections.filter(([key])=>hasModule(project,key)).map(([key,Icon])=><SidebarMenuItem key={key}><SidebarMenuButton isActive={section===key} disabled={saving||loading} onClick={()=>navigate(key)}><Icon/><span>{SECTION_LABELS[key]}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroup>}
        <SidebarGroup><div className="sidebar-label-row"><SidebarGroupLabel>PROJECTS</SidebarGroupLabel>{user&&<Button variant="ghost" size="icon" aria-label="New production" disabled={saving||loading} onClick={()=>setProjectDialog("new")}><Plus size={16}/></Button>}</div><SidebarMenu>{listed.map(p=><SidebarMenuItem key={p.id}><SidebarMenuButton isActive={p.id===project?.id&&section!=="projects"&&section!=="settings"} className="project-nav" disabled={saving||loading} onClick={()=>openProduction(p.id)}><FolderOpen/><span>{p.title}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroup>
        {section==="shots"&&scenes.length>0&&<SidebarGroup><SidebarGroupLabel>SCENES</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton isActive={scene==="All scenes"} onClick={()=>{setScene("All scenes");setOpenMobile(false);}}><Film/><span>All scenes</span><span className="side-count">{allShots.length}</span></SidebarMenuButton></SidebarMenuItem>{scenes.map(s=><SidebarMenuItem key={s}><SidebarMenuButton isActive={scene===s} onClick={()=>{setScene(s);setOpenMobile(false);}}><span className="scene-number">{s.padStart(2,"0")}</span><span>Scene {s}</span><span className="side-count">{allShots.filter(x=>x.scene===s).length}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarGroup>}
      </SidebarContent>
      <SidebarFooter className="production-sidebar-footer"><SidebarMenu><SidebarMenuItem><SidebarMenuButton isActive={section==="settings"} onClick={()=>navigate("settings")} disabled={saving}><Settings size={17}/><span>Settings</span></SidebarMenuButton></SidebarMenuItem></SidebarMenu><div className="side-footer"><span className="owner-avatar">{user?.name.trim().charAt(0)||"S"}</span><div><strong>{user?.name||"Smooth Studios"}</strong><small>{user?.admin?"Owner · All projects":"Team · Your projects"}</small></div></div></SidebarFooter>
    </Sidebar>
    <main className="workspace-main">
      <header className="topbar"><div className="breadcrumb"><SidebarTrigger aria-label="Toggle project navigation"/><span>Productions</span><ChevronRight size={14}/><strong>{section==="projects"&&!user?.admin?"Your productions":SECTION_LABELS[section]}</strong></div><span className="save-state" role="status" title="Team updates sync automatically">{saving?<><Loader2 size={14} className="spin"/>Saving…</>:saveError?<><X size={14}/>Not saved</>:syncProblem?<><Loader2 size={14} className="spin"/>Reconnecting…</>:remoteWaiting?<>Team Updates</>:project?.revision?<><CheckCheck size={16}/>Saved</>:null}</span><ThemeToggle/><AccountActions/></header>
      <ProductionRefresh onRefresh={refreshData} blocked={openMobile||saving||loading||drafts>0} page={section+":"+view+":"+(project?.id||"")} request={toolbarRefresh} quietRequestId={quietRefresh}/>
      <div className="production-refresh-body">
      {loading?<div className="workspace-loading"><Loader2 className="spin"/><p>Opening your productions…</p></div>:loadError?<Empty><EmptyHeader><EmptyMedia variant="icon"><FolderOpen/></EmptyMedia><EmptyTitle>Couldn’t open your projects</EmptyTitle><EmptyDescription>{loadError}</EmptyDescription></EmptyHeader><Button onClick={()=>loadProject()}>Try again</Button></Empty>:section==="settings"?<DashboardSettings admin={!!user?.admin}/>:section==="projects"?<ProductionProjects projects={listed} admin={!!user?.admin} onNew={()=>setProjectDialog("new")} onOpen={openProduction} onExport={()=>setExportScope("all")}/>:project&&user&&<>
        <section className="project-heading"><div><div className="eyebrow">{SECTION_LABELS[section].toUpperCase()}</div><div className="title-line"><h1>{project.title}</h1>{canEdit&&<Button variant="ghost" size="icon" aria-label="Edit project details" onClick={()=>setProjectDialog("edit")} disabled={saving}><Pencil size={17}/></Button>}</div><div className="project-meta"><span><Clapperboard size={14}/>{project.client||"Smooth Studios"}</span><span><CalendarDays size={14}/>{project.date?new Date(project.date+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"Shoot date not set"}</span><span className="project-stage">{productionOf(project).stage}</span></div></div><div className="project-actions"><Button variant="outline" onClick={()=>setExportScope("current")} disabled={saving}><Download size={16}/>Export PDF</Button>{user&&<><Button className="new-production-action" variant="outline" onClick={()=>setProjectDialog("new")} disabled={saving}><Plus/>New production</Button><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="Project actions" disabled={saving}><MoreHorizontal/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>setProjectDialog("edit")}><Pencil/>Project details</DropdownMenuItem><DropdownMenuItem onSelect={()=>setProjectDialog("copy")}><Copy/>Copy shot list to new project</DropdownMenuItem>{project.revision>0&&canManage&&<><DropdownMenuSeparator/><DropdownMenuItem variant="destructive" onSelect={()=>setConfirm({title:"Delete this production?",description:"This removes the shot list, crew assignments, tasks, schedules, documents, and expenses for "+project.title+". This cannot be undone.",action:async()=>{try{await request("/api/projects/"+project.id,"DELETE");await loadProject();setSection("projects");toast.success("Production deleted");}catch(e){toast.error(errorText(e));}}})}><Trash2/>Delete production</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu></>}</div></section>
        <div className="mobile-section-picker"><Choice label="Project section" value={SECTION_LABELS[section]} options={projectSections.filter(([key])=>hasModule(project,key)).map(([key])=>SECTION_LABELS[key])} onChange={label=>{const item=projectSections.find(([key])=>SECTION_LABELS[key]===label);if(item)navigate(item[0]);}}/></div>
        {project.brief&&<p className="project-brief">{project.brief}</p>}
        {saveError&&<div className="error-banner" role="alert"><span>{saveError}</span><Button variant="ghost" size="icon" onClick={()=>setSaveError("")} aria-label="Dismiss error"><X size={16}/></Button></div>}
        {section!=="shots"?<ProductionModules key={project.id} section={section} project={project} user={user} canEdit={canEdit} save={persist} saving={saving} onSection={navigate}/>:<>
        <section className="summary-strip" aria-label="Project overview"><div className="summary-item"><span className="summary-icon"><Film/></span><div><strong>{allShots.length.toString().padStart(2,"0")} <small>shots</small></strong><span>{scenes.length} scenes</span></div></div><div className="summary-item"><span className="summary-icon"><CheckCheck/></span><div><strong>{completed.toString().padStart(2,"0")} <small>complete</small></strong><Progress className="mini-progress" value={allShots.length?completed/allShots.length*100:0} aria-label="Shots completed"/></div></div><div className="summary-item"><span className="summary-icon"><Camera/></span><div><strong>{timeLabel(duration)}</strong><span>Planned screen time</span></div></div></section>

        <Tabs value={view} onValueChange={setView} className="workspace-tabs">
          <div className="workspace-toolbar"><TabsList className="view-tabs"><TabsTrigger value="table"><List size={16}/><span className="desktop-label">Table</span><span className="mobile-label">Shot cards</span></TabsTrigger><TabsTrigger value="storyboard"><LayoutGrid size={16}/>Storyboard</TabsTrigger></TabsList>{canEdit&&<div className="toolbar-actions"><Button variant="outline" onClick={()=>setCustomize(true)} disabled={saving}><SlidersHorizontal size={16}/><span>Customize</span></Button><Button onClick={addShot} disabled={saving}><Plus size={17}/>Add shot</Button></div>}</div>
          <Button className="mobile-filter-toggle" variant="outline" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}><SlidersHorizontal size={16}/>Filters & sort{activeFilters?" · Active":""}<ChevronDown size={16}/></Button><div className={"filters "+(showFilters?"filters-open":"")}><div className="search-box"><Search size={16}/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a shot…" aria-label="Search shot descriptions and details"/></div><Choice value={scene} onChange={setScene} options={["All scenes",...scenes]} label="Filter by scene"/><Choice value={status} onChange={setStatus} options={["All statuses",...STATUS]} label="Filter by status"/><Choice value={priority} onChange={setPriority} options={["All priorities",...PRIORITY]} label="Filter by priority"/><Choice value={location} onChange={setLocation} options={["All locations",...locations]} label="Filter by location"/>{activeFilters&&<Button variant="ghost" onClick={clearFilters}><X size={14}/>Clear</Button>}<div className="sort-control"><Choice value={sort} onChange={setSort} options={["Story order","Shooting order"]} label="Sort shots"/></div></div>
          <div className="result-line"><span>{activeFilters?filtered.length+" of ":""}{allShots.length} shots{scene!=="All scenes"?" · Scene "+scene:""}</span><span>{!canEdit?"Open a shot to view its details and references":view==="table"?"Click a shot to edit its details":"Click a frame to add reference images"}</span></div>
          {!filtered.length?<Empty className="shots-empty"><EmptyHeader><EmptyMedia variant="icon"><Clapperboard/></EmptyMedia><EmptyTitle>{allShots.length?"No shots match these filters":"Your next production starts here"}</EmptyTitle><EmptyDescription>{allShots.length?"Adjust your filters to see more of the shot list.":"Add your first shot, then build the scene with descriptions, camera choices, and image references."}</EmptyDescription></EmptyHeader>{(allShots.length>0||canEdit)&&<Button onClick={allShots.length?clearFilters:addShot}>{allShots.length?"Clear filters":"Add first shot"}</Button>}</Empty>:<>
            <TabsContent value="table" className="table-panel"><div className="desktop-shot-table"><Table className="shot-table"><TableHeader><TableRow><TableHead className="shot-number-cell">Scene / Shot</TableHead>{columns.includes("references")&&<TableHead>Pictures</TableHead>}<TableHead className="description-cell">Description</TableHead>{columns.includes("status")&&<TableHead>Status</TableHead>}{visibleFields.map(f=><TableHead key={f.key}>{f.label}</TableHead>)}{columns.includes("priority")&&<TableHead>Priority</TableHead>}{columns.includes("order")&&<TableHead>Shoot order</TableHead>}{columns.includes("setup")&&<TableHead>Setup</TableHead>}{columns.includes("duration")&&<TableHead>Duration</TableHead>}<TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader><TableBody>{filtered.map((shot,i)=><TableRow key={shot.id} className={(shot.status==="Complete"?"completed-row ":"")+(i===0||filtered[i-1].scene!==shot.scene?"scene-start":"")}>
              <TableCell className="shot-number-cell"><button className="shot-number" onClick={()=>openShot(shot)}><span>{shot.scene.padStart(2,"0")}</span><strong>{shot.number.padStart(2,"0")}</strong></button></TableCell>
              {columns.includes("references")&&<TableCell><button className="table-image" onClick={()=>openShot(shot,"images")} aria-label={(canEdit?"Edit":"View")+" images for shot "+shot.scene+"."+shot.number}>{shot.references.length?<><ReferenceImage image={shot.references[0]}/>{shot.references.length>1&&<span className="image-count">+{shot.references.length-1}</span>}</>:<><ImagePlus size={20}/><span>{canEdit?"Add image":"No image"}</span></>}</button></TableCell>}
              <TableCell className="description-cell"><button className="description-button" onClick={()=>openShot(shot)}>{shot.description||(canEdit?"Add shot description":"No description yet")}</button></TableCell>
              {columns.includes("status")&&<TableCell><StatusControl shot={shot}/></TableCell>}
              {visibleFields.map(f=><TableCell key={f.key}><button className="cell-edit" onClick={()=>openShot(shot,f.group===GROUPS[1]||f.group===GROUPS[2]?"production":f.group===GROUPS[3]?"schedule":"details")}>{shot.values[f.key]||<span className="muted">—</span>}</button></TableCell>)}
              {columns.includes("priority")&&<TableCell><Badge value={shot.priority} kind="priority"/></TableCell>}{columns.includes("order")&&<TableCell><span className="order-number">{String(shot.order).padStart(2,"0")}</span></TableCell>}{columns.includes("setup")&&<TableCell><button className="cell-edit nowrap" onClick={()=>openShot(shot,"schedule")}>{shot.setup?shot.setup+" min":"—"}</button></TableCell>}{columns.includes("duration")&&<TableCell><button className="cell-edit nowrap" onClick={()=>openShot(shot,"schedule")}>{timeLabel(shot.duration)}</button></TableCell>}<TableCell><ShotMenu shot={shot}/></TableCell>
            </TableRow>)}</TableBody></Table></div><div className="mobile-shot-list">{filtered.map(shot=><article className={"mobile-shot-card "+(shot.status==="Complete"?"is-complete":"")} key={shot.id}><div className="mobile-shot-heading"><strong>Scene {shot.scene} / Shot {shot.number}</strong><ShotMenu shot={shot}/></div><div className="mobile-shot-status"><StatusControl shot={shot}/><Badge value={shot.priority} kind="priority"/></div>{shot.references.length>0&&<button className="mobile-shot-image" onClick={()=>openShot(shot,"images")} aria-label={"Reference images for shot "+shot.scene+"."+shot.number}><ReferenceImage image={shot.references[0]}/><span>{shot.references.length} reference{shot.references.length===1?"":"s"}</span></button>}<p className="mobile-shot-description">{shot.description||"No description yet."}</p><dl className="mobile-shot-facts">{project.fields.filter(f=>["size","angle","direction","movement"].includes(f.key)).map(f=><div key={f.key}><dt>{f.label}</dt><dd>{shot.values[f.key]||"Not set"}</dd></div>)}</dl><details className="mobile-shot-details"><summary>All shot details<ChevronDown size={16}/></summary><dl className="mobile-shot-facts"><div><dt>Shooting order</dt><dd>{shot.order}</dd></div><div><dt>Setup</dt><dd>{shot.setup} min</dd></div><div><dt>Duration</dt><dd>{timeLabel(shot.duration)}</dd></div>{project.fields.filter(f=>!["size","angle","direction","movement"].includes(f.key)).map(f=><div key={f.key} className={f.type==="textarea"?"wide":""}><dt>{f.label}</dt><dd>{shot.values[f.key]||"Not set"}</dd></div>)}</dl></details><Button variant="outline" onClick={()=>openShot(shot)}>{canEdit?<Pencil size={16}/>:<Eye size={16}/>} {canEdit?"Edit shot":"View shot"}</Button></article>)}</div>{canEdit&&<button className="add-table-row" onClick={addShot} disabled={saving}><Plus size={16}/>Add a shot</button>}</TabsContent>
            <TabsContent value="storyboard"><div className="storyboard-grid">{filtered.map(shot=><article key={shot.id} className={"shot-card "+(shot.status==="Complete"?"is-complete":"")}><div className="card-top"><button className="card-number" onClick={()=>openShot(shot)}>SCENE {shot.scene.padStart(2,"0")}<span>/</span>SHOT {shot.number.padStart(2,"0")}</button><ShotMenu shot={shot}/></div><button className={"story-frame "+(!shot.references.length?"empty-frame":"")} onClick={()=>openShot(shot,"images")} aria-label={"Images for shot "+shot.scene+"."+shot.number}>{shot.references.length?<><ReferenceImage image={shot.references[0]}/><span className="frame-counter"><ImageIcon size={13}/>{shot.references.length}</span></>:<><ImagePlus size={28}/><span>{canEdit?"Add reference image":"No reference images"}</span><small>Storyboard, photo, or frame grab</small></>}</button><div className="card-content"><div className="framing-tags">{["size","movement"].map(key=>shot.values[key]&&<span key={key}>{shot.values[key]}</span>)}</div><button className="card-description" onClick={()=>openShot(shot)}>{shot.description||(canEdit?"Add shot description":"No description yet")}</button><div className="card-detail-line"><span><MapPin size={13}/>{shot.values.location||"Location not set"}</span><span><Clock3 size={13}/>{shot.setup||0} min setup</span></div><div className="card-bottom"><StatusControl shot={shot}/><Badge value={shot.priority} kind="priority"/></div></div></article>)}{canEdit&&<button className="new-shot-card" onClick={addShot} disabled={saving}><span><Plus size={25}/></span>Add a shot</button>}</div></TabsContent>
          </>}
          <footer className="workspace-foot"><span>SMOOTH STUDIOS <span className="foot-slash">/</span> SHOT LIST</span></footer>
        </Tabs>
        </>}
      </>}
      </div>
      <ProductionToolbar items={toolbarItems} active={toolbarActive} onNavigate={navigateToolbar} hidden={openMobile||!!editor||customize||!!projectDialog||!!confirm||!!review||!!exportScope||drafts>0} disabled={saving||loading}/>
    </main>
    {project&&editor&&<ShotEditor key={editor.shot.id} initial={editor.shot} initialTab={editor.tab} canEdit={canEdit} projectId={project.revision?project.id:undefined} fields={project.fields} saving={saving} onSave={saveShot} onClose={()=>setEditor(null)}/>}
    {project&&canEdit&&customize&&<CustomizeDialog project={project} saving={saving} onSave={async(fields,columns)=>{const ok=await persist({...project,fields,columns},"Categories updated");if(ok)setCustomize(false);}} onClose={()=>setCustomize(false)}/>}
    {projectDialog&&user&&(projectDialog!=="edit"||canEdit)&&<ProjectDialog mode={projectDialog} project={project} saving={saving} onClose={()=>setProjectDialog(null)} onSave={async(p,teamAccountIds)=>{const ok=await persist(p,projectDialog==="edit"?"Project updated":"Project created",teamAccountIds);if(ok){clearFilters();if(projectDialog!=="edit"||!hasModule(p,section))setSection("overview");setProjectDialog(null);}}}/>}
    {review&&<ConflictReview key={review.token} review={review} onDone={finishReview}/>}
    {exportScope&&<ExportDialog scope={exportScope} project={project} projects={listed} onClose={()=>setExportScope(null)}/>}
    <AlertDialog open={!!confirm} onOpenChange={v=>!v&&setConfirm(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.description}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={()=>confirm?.action()}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}

function ShotEditor({initial,initialTab,canEdit,projectId,fields,saving,onSave,onClose}:{initial:Shot;initialTab:string;canEdit:boolean;projectId?:string;fields:Field[];saving:boolean;onSave:(s:Shot)=>Promise<boolean>;onClose:()=>void}){
  useProjectDraft();
  const [shot,setShot]=useState(initial),[tab,setTab]=useState(initialTab),[uploading,setUploading]=useState(false),[dragging,setDragging]=useState(false),[discard,setDiscard]=useState(false),[expanded,setExpanded]=useState<Reference|null>(null),[localError,setLocalError]=useState("");
  const fileInput=useRef<HTMLInputElement>(null);const uploadLock=useRef(false);
  const [uploadProgress,setUploadProgress]=useState(0);
  const [orderInput,setOrderInput]=useState(String(initial.order));
  const dirty=JSON.stringify(shot)!==JSON.stringify(initial)||orderInput!==String(initial.order);
  useEffect(()=>{const prevent=(e:BeforeUnloadEvent)=>{if(dirty||uploading){e.preventDefault();e.returnValue="";}};window.addEventListener("beforeunload",prevent);return()=>window.removeEventListener("beforeunload",prevent);},[dirty,uploading]);
  function close(){if(saving||uploading)return;if(dirty)setDiscard(true);else onClose();}
  function set<K extends keyof Shot>(key:K,value:Shot[K]){setShot(s=>({...s,[key]:value}));}
  function renderFields(group:string){return fields.filter(f=>f.group===group).map(f=><FormField key={f.key} label={f.label} wide={f.type==="textarea"}>{f.type==="select"?<Choice label={f.label} value={shot.values[f.key]||""} options={f.options||[]} empty="Not set" onChange={v=>setShot(s=>({...s,values:{...s.values,[f.key]:v}}))}/>:f.type==="textarea"?<Textarea aria-label={f.label} value={shot.values[f.key]||""} onChange={e=>setShot(s=>({...s,values:{...s.values,[f.key]:e.target.value}}))} rows={3}/>:<Input type={f.type==="number"?"number":"text"} aria-label={f.label} value={shot.values[f.key]||""} onChange={e=>setShot(s=>({...s,values:{...s.values,[f.key]:e.target.value}}))}/>}</FormField>);}
  async function upload(files:FileList|File[]){
    if(!canEdit||uploadLock.current)return;uploadLock.current=true;setUploading(true);setLocalError("");
    const remaining=8-shot.references.length;const selected=Array.from(files).slice(0,remaining);
    if(files.length>remaining)toast.info("A shot can hold up to 8 images.");
    const failures:string[]=[];
    try{for(const file of selected){
      try{const image=await uploadReference(file,projectId,setUploadProgress);setShot(s=>({...s,references:[...s.references,image]}));}
      catch(e){failures.push(file.name+": "+errorText(e));}
    }}finally{setUploading(false);uploadLock.current=false;if(fileInput.current)fileInput.current.value="";}
    if(failures.length){setLocalError(failures.join("\n"));toast.error(failures[0]);}
  }

  async function save(){if(!canEdit)return;if(!shot.scene.trim()||!shot.number.trim()){setLocalError("Add a scene and shot number.");return;}const order=Number(orderInput.trim());if(!/^\d+$/.test(orderInput.trim())||!Number.isSafeInteger(order)||order<1||order>100000){setLocalError("Enter a whole shooting order from 1 to 100,000.");setTab("schedule");return;}setLocalError("");const ok=await onSave({...shot,order,scene:shot.scene.trim(),number:shot.number.trim()});if(ok)onClose();}
  return <>
    <Sheet open onOpenChange={v=>!v&&!expanded&&!discard&&close()}><SheetContent className="shot-editor" showCloseButton={false} onInteractOutside={e=>{e.preventDefault();if(!expanded&&!discard)close();}} onEscapeKeyDown={e=>{if(!expanded&&!discard){e.preventDefault();close();}}}>
      <SheetHeader className="editor-header"><div><span className="eyebrow">SHOT DETAILS</span><SheetTitle>Scene {shot.scene || "—"} <span className="muted">/</span> Shot {shot.number || "—"}</SheetTitle><SheetDescription>{canEdit?"Plan the frame. Keep every detail together.":"View the framing, production notes, and reference images."}</SheetDescription></div><Button variant="ghost" size="icon" onClick={close} disabled={saving||uploading} aria-label="Close shot editor"><X/></Button></SheetHeader>
      <Tabs value={tab} onValueChange={setTab} className="editor-tabs"><TabsList className="editor-tab-list"><TabsTrigger value="details">Framing</TabsTrigger><TabsTrigger value="production">Production</TabsTrigger><TabsTrigger value="schedule">Schedule & takes</TabsTrigger><TabsTrigger value="images">Images <span className="tab-count">{shot.references.length}</span></TabsTrigger></TabsList>
        <div className="editor-scroll">
          <TabsContent value="details"><fieldset className="view-only-fields" disabled={!canEdit||saving}><div className="form-grid"><FormField label="Scene #"><Input aria-label="Scene number" value={shot.scene} onChange={e=>set("scene",e.target.value)} placeholder="1"/></FormField><FormField label="Shot #" hint="Moves this shot and renumbers the scene on save. Numbers beyond the last position place it at the end."><Input inputMode="numeric" aria-label="Shot number" value={shot.number} onChange={e=>set("number",e.target.value)} placeholder="1"/></FormField><FormField label="Description / action" wide><Textarea aria-label="Shot description" value={shot.description} onChange={e=>set("description",e.target.value)} rows={4} placeholder="What happens in this shot?"/></FormField></div><h3 className="form-section-title">Framing & movement</h3><p className="section-hint">Size is the framing. Angle is camera height. Direction is your position around the subject.</p><div className="form-grid">{renderFields(GROUPS[0])}</div>{fields.some(f=>!GROUPS.includes(f.group))&&<><h3 className="form-section-title">Custom details</h3><div className="form-grid">{[...new Set(fields.filter(f=>!GROUPS.includes(f.group)).map(f=>f.group))].map(g=><div className="contents" key={g}>{renderFields(g)}</div>)}</div></>}</fieldset></TabsContent>
          <TabsContent value="production"><fieldset className="view-only-fields" disabled={!canEdit||saving}><h3 className="form-section-title first">Production details</h3><div className="form-grid">{renderFields(GROUPS[1])}</div><h3 className="form-section-title">Lighting & sound</h3><div className="form-grid">{renderFields(GROUPS[2])}</div></fieldset></TabsContent>
          <TabsContent value="schedule"><fieldset className="view-only-fields" disabled={!canEdit||saving}><h3 className="form-section-title first">Schedule & progress</h3><div className="form-grid"><FormField label="Shooting Order" hint="Moves this shot to that position and shifts the other shots. Numbers beyond the last position go at the end."><Input type="text" inputMode="numeric" pattern="[0-9]*" aria-label="Shooting order" value={orderInput} onChange={e=>setOrderInput(e.target.value)} disabled={saving}/></FormField><FormField label="Estimated setup (minutes)" hint="Lighting, gear, and talent preparation."><Input type="number" min="0" max="10000" aria-label="Estimated setup in minutes" value={shot.setup} onChange={e=>set("setup",Math.max(0,Number(e.target.value)||0))}/></FormField><FormField label="Shot duration (seconds)" hint="Estimated screen time in the finished edit."><Input type="number" min="0" max="100000" aria-label="Shot duration in seconds" value={shot.duration} onChange={e=>set("duration",Math.max(0,Number(e.target.value)||0))}/></FormField><FormField label="Priority"><Choice label="Shot priority" value={shot.priority} options={PRIORITY} onChange={v=>set("priority",v)}/></FormField><FormField label="Completion status"><Choice label="Shot status" value={shot.status} options={STATUS} onChange={v=>set("status",v)}/></FormField></div><h3 className="form-section-title">On-set notes</h3><div className="form-grid">{renderFields(GROUPS[3])}</div></fieldset></TabsContent>
          <TabsContent value="images"><h3 className="form-section-title first">Reference images</h3><p className="section-hint">{canEdit?"Add storyboards, inspiration, or frame grabs. The first image is the cover in both views.":"Storyboards, inspiration, and frame grabs for this shot."}</p>{canEdit&&<><input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" aria-label="Upload reference images" onChange={e=>e.target.files&&upload(e.target.files)} disabled={uploading||shot.references.length>=8}/>
            <button className={"upload-zone "+(dragging?"is-dragging":"")} disabled={uploading||shot.references.length>=8} onClick={()=>fileInput.current?.click()} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);if(!uploading&&shot.references.length<8)upload(e.dataTransfer.files);}}>{uploading?<Loader2 className="spin"/>:<Upload/>}<strong>{uploading?"Uploading "+uploadProgress+"%…":shot.references.length>=8?"8 images added":"Drop images here or click to upload"}</strong><span>JPG, PNG, WebP, GIF · Up to 12 MB each · Original quality · 8 per shot</span></button></>}
            <div className="reference-gallery">{shot.references.map((r,i)=><div className="reference-card" key={r.id}><button className="reference-preview" onClick={()=>setExpanded(r)} aria-label={"Enlarge "+r.name}><ReferenceImage image={r}/><Expand size={16}/>{i===0&&<span>Cover</span>}</button><div className="reference-details"><span className="reference-name">{r.name}</span><Input readOnly={!canEdit} aria-label={"Caption for "+r.name} placeholder="Add image notes…" value={r.caption} onChange={e=>set("references",shot.references.map(x=>x.id===r.id?{...x,caption:e.target.value}:x))}/>{canEdit&&<div className="reference-actions">{i>0&&<Button size="sm" variant="ghost" onClick={()=>set("references",[r,...shot.references.filter(x=>x.id!==r.id)])}>Make cover</Button>}<Button size="sm" variant="ghost" onClick={()=>set("references",shot.references.filter(x=>x.id!==r.id))} aria-label={"Remove "+r.name}><Trash2 size={14}/>Remove</Button></div>}</div></div>)}</div>
          </TabsContent>
        </div>
      </Tabs>
      {localError&&<p className="editor-error" role="alert">{localError}</p>}
      <div className="editor-footer"><span>{!canEdit?"View only":uploading?"Keep this open until uploads finish.":dirty?"Changes ready to save":"Edit any field to customize this shot."}</span><div><Button variant="outline" onClick={close} disabled={saving||uploading}>{canEdit?"Cancel":"Close"}</Button>{canEdit&&<Button onClick={save} disabled={saving||uploading}>{saving?<Loader2 className="spin"/>:<Check/>}Save shot</Button>}</div></div>
    </SheetContent></Sheet>
    <AlertDialog open={discard} onOpenChange={setDiscard}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle><AlertDialogDescription>Your changes to this shot have not been saved.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={onClose}>Discard changes</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <Dialog open={!!expanded} onOpenChange={v=>!v&&setExpanded(null)}><DialogContent className="image-dialog"><DialogHeader><DialogTitle>{expanded?.name}</DialogTitle><DialogDescription>{expanded?.caption||"Shot reference image"}</DialogDescription></DialogHeader>{expanded&&<ReferenceImage image={expanded} className="expanded-image"/>}</DialogContent></Dialog>
  </>;
}

function CustomizeDialog({project,saving,onSave,onClose,creating=false}:{project:Project;saving:boolean;creating?:boolean;onSave:(f:Field[],c:string[])=>Promise<void>;onClose:()=>void}){
  useProjectDraft();
  const [fields,setFields]=useState(()=>structuredClone(project.fields)),[columns,setColumns]=useState(project.columns||DEFAULT_COLUMNS),[editKey,setEditKey]=useState<string|null>(null),[newName,setNewName]=useState(""),[newType,setNewType]=useState("text"),[newOptions,setNewOptions]=useState(""),[newGroup,setNewGroup]=useState(GROUPS[0]),[error,setError]=useState("");
  const edited=fields.find(f=>f.key===editKey);
  function patch(key:string,p:Partial<Field>){setFields(fs=>fs.map(f=>f.key===key?{...f,...p}:f));}
  function add(){if(!newName.trim()){setError("Name your category first.");return;}const opts=[...new Set(newOptions.split("\n").map(x=>x.trim()).filter(Boolean))];if(newType==="select"&&(!opts.length||opts.length>100||opts.some(o=>o.length>160))){setError("Add 1–100 dropdown options, up to 160 characters each.");return;}if(fields.length>=60){setError("You can add up to 60 categories.");return;}setFields(fs=>[...fs,{key:"custom_"+uid(),label:newName.trim(),type:newType as Field["type"],group:newGroup,visible:true,custom:true,...(newType==="select"?{options:opts}:{})}]);setNewName("");setNewOptions("");setError("");toast.success("Category added to this draft");}
  async function save(){const clean=fields.map(f=>({...f,label:f.label.trim(),...(f.options?{options:[...new Set(f.options.map(x=>x.trim()).filter(Boolean))]}:{})}));if(clean.some(f=>!f.label||f.label.length>80||(f.type==="select"&&(!f.options?.length||f.options.length>100||f.options.some(o=>o.length>160))))){setError("Use names up to 80 characters and 1–100 dropdown options, up to 160 characters each.");return;}await onSave(clean,columns);}
  return <Dialog open onOpenChange={v=>!v&&!saving&&onClose()}><DialogContent className="customize-dialog"><DialogHeader><DialogTitle>{creating?"Create project categories":"Make this shot list yours"}</DialogTitle><DialogDescription>Choose your table columns, edit dropdown choices, and add categories. All fields stay available in the shot editor.</DialogDescription></DialogHeader><Tabs defaultValue={creating&&!project.fields.length?"new":"columns"}><TabsList><TabsTrigger value="columns">Columns & dropdowns</TabsTrigger><TabsTrigger value="new">Add a category</TabsTrigger></TabsList><div className="customize-scroll"><TabsContent value="columns"><div className="column-presets"><Button size="sm" variant="outline" onClick={()=>{setColumns(["references","status","priority"]);setFields(fs=>fs.map(f=>({...f,visible:["size","movement","location"].includes(f.key)})));}}>Essentials</Button><Button size="sm" variant="outline" onClick={()=>{setColumns(BASE_COLUMNS.map(c=>c.key));setFields(fs=>fs.map(f=>({...f,visible:true})));}}>Show all</Button><span>Scene, shot #, and description always appear.</span></div><div className="column-grid">{BASE_COLUMNS.map(c=><label className="column-toggle" key={c.key}><Checkbox checked={columns.includes(c.key)} onCheckedChange={v=>setColumns(prev=>v?[...prev,c.key]:prev.filter(x=>x!==c.key))}/><span>{c.label}</span></label>)}</div>{[...new Set(fields.map(f=>f.group))].map(g=><section key={g} className="category-group"><h3>{g}</h3>{fields.filter(f=>f.group===g).map(f=><div key={f.key}><div className="category-row"><label className="column-toggle"><Checkbox checked={f.visible} onCheckedChange={v=>patch(f.key,{visible:!!v})}/><span>{f.label}</span></label><span className="category-type">{f.type==="select"?"Dropdown":f.type==="textarea"?"Notes":f.type==="number"?"Number":"Text"}</span><Button variant="ghost" size="icon" aria-label={"Edit "+f.label+" category"} onClick={()=>setEditKey(editKey===f.key?null:f.key)}><Pencil size={14}/></Button></div>{edited?.key===f.key&&<div className="category-edit"><FormField label="Category name"><Input aria-label="Category name" value={f.label} maxLength={80} onChange={e=>patch(f.key,{label:e.target.value})}/></FormField>{f.type==="select"&&<FormField label="Dropdown choices" hint="One choice per line."><Textarea aria-label={"Options for "+f.label} value={(f.options||[]).join("\n")} onChange={e=>patch(f.key,{options:e.target.value.split("\n")})} rows={5}/></FormField>}{f.custom&&<Button variant="ghost" className="danger-text" onClick={()=>{setFields(fs=>fs.filter(x=>x.key!==f.key));setEditKey(null);}}><Trash2 size={14}/>Remove category</Button>}</div>}</div>)}</section>)}</TabsContent><TabsContent value="new"><div className="form-grid add-category-form"><FormField label="Category name" wide><Input aria-label="New category name" placeholder="e.g. Continuity notes or VFX" value={newName} maxLength={80} onChange={e=>setNewName(e.target.value)}/></FormField><FormField label="Field type"><Choice label="New category type" value={({text:"Single-line text",textarea:"Long notes",select:"Dropdown",number:"Number"} as Record<string,string>)[newType]} options={["Single-line text","Long notes","Dropdown","Number"]} onChange={v=>setNewType(({"Single-line text":"text","Long notes":"textarea",Dropdown:"select",Number:"number"} as Record<string,string>)[v])}/></FormField><FormField label="Section"><Choice label="New category section" value={newGroup} options={GROUPS} onChange={setNewGroup}/></FormField>{newType==="select"&&<FormField label="Dropdown options" wide hint="One option per line."><Textarea aria-label="New dropdown options" rows={5} value={newOptions} onChange={e=>setNewOptions(e.target.value)} placeholder={"Option one\nOption two"}/></FormField>}</div><Button variant="outline" onClick={add}><Plus/>Add category</Button><p className="section-hint">New categories are added to this project. Start a new project with the current categories to reuse them.</p></TabsContent></div></Tabs>{error&&<p className="editor-error" role="alert">{error}</p>}<DialogFooter><Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={save} disabled={saving}>{saving?<Loader2 className="spin"/>:<Check/>}{creating?"Use these categories":"Save customization"}</Button></DialogFooter></DialogContent></Dialog>;
}

function ProjectDialog({mode,project,saving,onSave,onClose}:{mode:"new"|"edit"|"copy";project:Project|null;saving:boolean;onSave:(p:Project,teamAccountIds?:string[])=>Promise<void>;onClose:()=>void}){
  useProjectDraft();
  const [title,setTitle]=useState(mode==="edit"?project?.title||"":mode==="copy"?(project?.title||"Shoot")+" — copy":"");
  const [client,setClient]=useState(mode==="edit"?project?.client||"":""),[date,setDate]=useState(mode==="edit"?project?.date||"":""),[brief,setBrief]=useState(mode==="edit"?project?.brief||"":""),[categorySource,setCategorySource]=useState("Current project categories"),[error,setError]=useState("");
  const [production,setProduction]=useState(()=>mode==="edit"&&project?productionOf(project):defaultProduction());
  const [teamAccountIds,setTeamAccountIds]=useState<string[]>([]);
  const [customCategories,setCustomCategories]=useState<{fields:Field[];columns:string[]}|null>(null);
  const [categoryEditor,setCategoryEditor]=useState<Project|null>(null);
  const chosenFields=categorySource==="Create custom categories"?(customCategories?.fields||[]):categorySource==="Standard categories"?FIELDS:project?.fields||FIELDS;
  const chosenColumns=categorySource==="Create custom categories"?(customCategories?.columns||DEFAULT_COLUMNS):categorySource==="Standard categories"?DEFAULT_COLUMNS:project?.columns||DEFAULT_COLUMNS;
  function editCategories(empty=false){const draft=blankProject("New production categories",empty&&!customCategories?[]:empty?customCategories!.fields:chosenFields);draft.columns=empty?(customCategories?.columns||DEFAULT_COLUMNS):chosenColumns;setCategoryEditor(draft);}
  const pending=useRef<Project|null>(null);
  async function save(){if(!title.trim()){setError("Give your project a name.");return;}
    let p:Project;
    if(mode==="edit"&&project)p={...project,title:title.trim(),client,date,brief,production};
    else {p=blankProject(title.trim(),chosenFields);p.id=pending.current?.id||p.id;p.client=client;p.date=date;p.brief=brief;p.production=production;p.columns=chosenColumns;if(mode==="copy"&&project)p.shots=project.shots.map(s=>({...structuredClone(s),id:uid(),status:"Planned",values:{...s.values,takes:""}}));pending.current=p;}
    await onSave(p,mode==="edit"?undefined:teamAccountIds);
  }
  return <><Dialog open onOpenChange={v=>!v&&!saving&&onClose()}><DialogContent className="project-dialog"><DialogHeader><DialogTitle>{mode==="edit"?"Project details":mode==="copy"?"Copy a shot list":"Start a production"}</DialogTitle><DialogDescription>{mode==="copy"?"Copy shots, image references, and shot categories into a new production. Crew, documents, schedules, and budgets start empty.":"Set the project details, production stage, and key dates."}</DialogDescription></DialogHeader><div className="project-dialog-scroll"><div className="form-grid"><FormField label="Project name" wide><Input aria-label="Project name" placeholder="e.g. Campaign name — shoot day 01" value={title} maxLength={160} onChange={e=>setTitle(e.target.value)} autoFocus/></FormField><FormField label="Client / production"><Input aria-label="Client or production" value={client} onChange={e=>setClient(e.target.value)} placeholder="Smooth Studios"/></FormField><FormField label="Shoot date"><Input aria-label="Shoot date" type="date" value={date} onChange={e=>setDate(e.target.value)}/></FormField><FormField label="Production stage"><Choice label="Production stage" value={production.stage} options={STAGES} onChange={v=>setProduction({...production,stage:v})}/></FormField><FormField label="Delivery deadline"><Input type="date" aria-label="Production deadline" value={production.due} onChange={e=>setProduction({...production,due:e.target.value})}/></FormField><FormField label="Project notes" wide><Textarea aria-label="Project notes" rows={3} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Concept, deliverables, or context for the shoot."/></FormField>{mode==="new"&&<FormField label="Category setup" wide><Choice label="Category setup" value={categorySource} options={["Current project categories","Standard categories","Create custom categories"]} onChange={value=>{if(value==="Create custom categories")editCategories(true);else setCategorySource(value);}}/></FormField>}</div>{mode==="new"&&<div className="create-category-summary"><div><strong>{chosenFields.length} shot-list categories</strong><p>{categorySource==="Create custom categories"?"Your custom category setup.":"Use this setup or customize it before creating the project."}</p><div className="category-preview-tags">{chosenFields.slice(0,5).map(f=><span key={f.key}>{f.label}</span>)}{chosenFields.length>5&&<span>+{chosenFields.length-5} more</span>}</div></div><Button type="button" variant="outline" onClick={()=>editCategories()}><SlidersHorizontal size={16}/>{customCategories&&categorySource==="Create custom categories"?"Edit categories":"Customize categories"}</Button></div>}<ModulePicker value={production.modules||[]} onChange={modules=>setProduction({...production,modules})} editing={mode==="edit"}/>{mode!=="edit"&&<TeamPicker value={teamAccountIds} onChange={setTeamAccountIds}/>}<p className="section-hint">Schedules use your studio’s local time.</p>{error&&<p className="editor-error" role="alert">{error}</p>}</div><DialogFooter><Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button disabled={saving} onClick={save}>{saving&&<Loader2 className="spin"/>}{mode==="edit"?"Save details":mode==="copy"?"Create copy":"Create project"}</Button></DialogFooter></DialogContent></Dialog>{categoryEditor&&<CustomizeDialog creating project={categoryEditor} saving={false} onClose={()=>setCategoryEditor(null)} onSave={async(fields,columns)=>{setCustomCategories({fields,columns});setCategorySource("Create custom categories");setCategoryEditor(null);}}/>}</>;
}
