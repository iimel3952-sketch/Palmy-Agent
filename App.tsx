import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { desc, eq } from 'drizzle-orm';
import { db } from './db/client';
import { codingDrafts, messages, settings } from './db/schema';
import migrations from './drizzle/migrations';
import { useAppStore, Tab } from './store/useAppStore';
const MODES = ['Palmy','WhatsApp','ChatGPT','Grok'];
const TABS: Tab[] = ['Chat','Coding','Outlook','GitHub','TestFlight','Settings'];
type Msg = typeof messages.$inferSelect; type Draft = typeof codingDrafts.$inferSelect;
export default function App() {
  const { success, error } = useMigrations(db, migrations);
  const { tab, setTab, mode, setMode, chatInput: input, setChatInput: setInput, draftTitle, setDraftTitle, draftBody, setDraftBody, name, setName, approval, setApproval } = useAppStore();
  const [msgs,setMsgs]=useState<Msg[]>([]); const [drafts,setDrafts]=useState<Draft[]>([]);
  const load=useCallback(async()=>{ if(!success) return;
    setMsgs((await db.select().from(messages).orderBy(desc(messages.id)).limit(200)).reverse());
    setDrafts(await db.select().from(codingDrafts).orderBy(desc(codingDrafts.updatedAt)));
    (await db.select().from(settings)).forEach(r=>{ if(r.key==='name')setName(r.value); if(r.key==='approval')setApproval(r.value); if(r.key==='mode')setMode(r.value); });
  },[success]);
  useEffect(()=>{load();},[load]);
  async function saveSetting(key:string,value:string){ await db.insert(settings).values({key,value}).onConflictDoUpdate({target:settings.key,set:{value}}); }
  async function send(){ const body=input.trim(); if(!body)return; setInput('');
    await db.insert(messages).values({mode,role:'user',body,createdAt:Date.now()});
    const reply=mode==='Palmy'?'Saved on this iPhone in SQLite. Live Palmy replies are not connected in this Expo build yet — no message was sent anywhere.':`${mode} is not connected yet in this app. Your message was saved locally only — nothing was sent.`;
    await db.insert(messages).values({mode,role:'assistant',body:reply,createdAt:Date.now()}); load(); }
  async function saveDraft(){ if(!draftTitle.trim()&&!draftBody.trim())return;
    await db.insert(codingDrafts).values({title:draftTitle.trim()||'Untitled draft',body:draftBody,updatedAt:Date.now()});
    setDraftTitle('');setDraftBody('');load();Alert.alert('Saved','Coding draft saved in SQLite on this device.'); }
  const notConnected=(s:string)=>Alert.alert('Not connected yet',`${s} live actions are not connected in this Expo build. No secrets are stored in the app. Sends/writes/invites/uploads always need Ji approval.`);
  if(error) return <View style={s.center}><Text style={s.h}>Database error</Text><Text style={s.sub}>{error.message}</Text></View>;
  if(!success) return <View style={s.center}><Text style={s.h}>Palmy Agent</Text><Text style={s.sub}>Setting up SQLite + Drizzle…</Text></View>;
  return (<KeyboardAvoidingView style={s.root} behavior={Platform.OS==='ios'?'padding':undefined}><StatusBar style="light"/>
    <View style={s.header}><Text style={s.title}>Palmy Agent</Text><Text style={s.sub}>React Native · Expo · SQLite · Drizzle · Zustand</Text></View>
    {tab==='Chat'&&<>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.row}>{MODES.map(m=><Pressable key={m} onPress={()=>{setMode(m);saveSetting('mode',m);}} style={[s.chip,mode===m&&s.chipOn]}><Text style={s.chipText}>{m}</Text></Pressable>)}</ScrollView>
      <FlatList data={msgs.filter(m=>m.mode===mode)} keyExtractor={m=>String(m.id)} style={{flex:1}} contentContainerStyle={{padding:16,gap:10}}
        ListEmptyComponent={<Text style={s.sub}>No {mode} messages yet. Messages persist in SQLite after closing/reopening.</Text>}
        renderItem={({item})=><View style={[s.bubble,item.role==='user'?s.me:s.them]}><Text style={s.body}>{item.body}</Text></View>}/>
      <View style={s.composer}><TextInput style={s.input} value={input} onChangeText={setInput} placeholder={`Message ${mode}…`} placeholderTextColor="#8b93a7" multiline/>
      <Pressable style={s.btn} onPress={send}><Text style={s.btnText}>Save / Send</Text></Pressable></View></>}
    {tab==='Coding'&&<ScrollView contentContainerStyle={s.page}><Text style={s.h}>Coding drafts</Text>
      <Text style={s.sub}>Saved locally in SQLite through Drizzle. Live Coding Bot builds are not connected in this app yet.</Text>
      <TextInput style={s.field} value={draftTitle} onChangeText={setDraftTitle} placeholder="Draft title" placeholderTextColor="#8b93a7"/>
      <TextInput style={[s.field,{minHeight:130}]} value={draftBody} onChangeText={setDraftBody} placeholder="What should Coding Bot build?" placeholderTextColor="#8b93a7" multiline/>
      <Pressable style={s.btn} onPress={saveDraft}><Text style={s.btnText}>Save draft</Text></Pressable>
      <Pressable style={s.btn2} onPress={()=>notConnected('Coding Bot')}><Text style={s.btnText}>Send to Coding Bot</Text></Pressable>
      {drafts.map(d=><View key={d.id} style={s.card}><Text style={s.cardTitle}>{d.title}</Text><Text style={s.body}>{d.body}</Text>
        <Pressable onPress={async()=>{await db.delete(codingDrafts).where(eq(codingDrafts.id,d.id));load();}}><Text style={s.danger}>Delete draft</Text></Pressable></View>)}
    </ScrollView>}
    {(['Outlook','GitHub','TestFlight'] as Tab[]).includes(tab)&&<ScrollView contentContainerStyle={s.page}><Text style={s.h}>{tab}</Text>
      <Text style={s.sub}>{tab==='TestFlight'?'Not on TestFlight yet. This Expo build runs in Expo Go for testing. TestFlight needs Apple Developer enrollment, an App Store Connect app record, and an EAS/Xcode build — see README.':`${tab} is not connected yet in this Expo build. No account, token, or password is stored in the app.`}</Text>
      <Pressable style={s.btn} onPress={()=>notConnected(tab)}><Text style={s.btnText}>Connect {tab}</Text></Pressable>
      <Text style={s.sub}>Sends, writes, invites, and uploads require Ji approval before they ever run.</Text></ScrollView>}
    {tab==='Settings'&&<ScrollView contentContainerStyle={s.page}><Text style={s.h}>Settings</Text>
      <Text style={s.sub}>Saved in SQLite on this device. No secrets/API keys/passwords/tokens in this app.</Text>
      <Text style={s.label}>Name</Text><TextInput style={s.field} value={name} onChangeText={setName} placeholder="Ji" placeholderTextColor="#8b93a7"/>
      <Text style={s.label}>Approval rule</Text><TextInput style={s.field} value={approval} onChangeText={setApproval} multiline/>
      <Pressable style={s.btn} onPress={async()=>{await saveSetting('name',name);await saveSetting('approval',approval);Alert.alert('Saved','Settings saved in SQLite.');}}><Text style={s.btnText}>Save settings</Text></Pressable>
      <Pressable style={s.btn2} onPress={async()=>{await db.delete(messages);load();Alert.alert('Cleared','Local chat messages deleted.');}}><Text style={s.btnText}>Clear local chat history</Text></Pressable>
      <Text style={s.sub}>Stack: Expo SDK 58 · React Native · expo-sqlite · Drizzle ORM · Zustand · TypeScript. SwiftUI version preserved separately.</Text></ScrollView>}
    <View style={s.tabs}>{TABS.map(t=><Pressable key={t} onPress={()=>setTab(t)} style={s.tab}><Text style={[s.tabText,tab===t&&s.tabOn]}>{t}</Text></Pressable>)}</View>
  </KeyboardAvoidingView>);
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:'#070a14'},center:{flex:1,backgroundColor:'#070a14',alignItems:'center',justifyContent:'center',padding:24},
 header:{paddingTop:58,paddingHorizontal:18,paddingBottom:10},title:{color:'#fff',fontSize:30,fontWeight:'800'},
 sub:{color:'#a7b0c2',fontSize:14,lineHeight:20},h:{color:'#fff',fontSize:24,fontWeight:'800',marginBottom:8},
 row:{flexGrow:0,paddingHorizontal:12},chip:{backgroundColor:'#141b2e',borderRadius:999,paddingHorizontal:16,paddingVertical:9,marginRight:8},
 chipOn:{backgroundColor:'#6d28d9'},chipText:{color:'#fff',fontWeight:'700'},
 bubble:{maxWidth:'86%',borderRadius:18,padding:12},me:{alignSelf:'flex-end',backgroundColor:'#6d28d9'},them:{alignSelf:'flex-start',backgroundColor:'#141b2e'},
 body:{color:'#eef2ff',fontSize:15,lineHeight:21},composer:{flexDirection:'row',gap:8,padding:12,alignItems:'flex-end'},
 input:{flex:1,color:'#fff',backgroundColor:'#11182a',borderRadius:16,padding:12,maxHeight:110},
 field:{color:'#fff',backgroundColor:'#11182a',borderRadius:14,padding:13,marginVertical:7},
 btn:{backgroundColor:'#7c3aed',borderRadius:14,paddingHorizontal:16,paddingVertical:13,alignItems:'center',marginVertical:6},
 btn2:{backgroundColor:'#1c2742',borderRadius:14,paddingHorizontal:16,paddingVertical:13,alignItems:'center',marginVertical:6},
 btnText:{color:'#fff',fontWeight:'800'},page:{padding:18,paddingBottom:30},
 card:{backgroundColor:'#11182a',borderRadius:16,padding:14,marginTop:12,gap:6},cardTitle:{color:'#fff',fontWeight:'800',fontSize:16},
 danger:{color:'#f87171',fontWeight:'700'},label:{color:'#cbd5e1',fontWeight:'700',marginTop:12},
 tabs:{flexDirection:'row',borderTopWidth:1,borderTopColor:'#1e293b',paddingBottom:22,paddingTop:8,backgroundColor:'#0b1020'},
 tab:{flex:1,alignItems:'center'},tabText:{color:'#8b93a7',fontSize:11,fontWeight:'700'},tabOn:{color:'#c4b5fd'}});
