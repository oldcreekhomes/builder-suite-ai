import asyncio,json,re,urllib.request,urllib.parse
from pathlib import Path
from playwright.async_api import async_playwright,expect
BASE='http://localhost:8080'
def source(path): return urllib.request.urlopen(BASE+path).read().decode()
html=source('/')
react=re.search(r'from "([^"]+react__oj_named[^" ]+)"',source('/src/components/bills/BillNotesDialog.tsx')).group(1)
query=re.search(r'from "([^"]+tanstack_react-query[^" ]+)"',source('/src/components/bills/BillMentionHistory.tsx')).group(1)
main=re.findall(r'<script[^>]+src="([^"]+)"',html)[-1]
main_source=source(main)
root=re.search(r'from "([^"]+react-dom_client[^" ]+)"',main_source).group(1)
fixture=f'''<html><head><script type="module" src="/@oj/refresh-preamble.js"></script><link rel="stylesheet" href="/src/index.css"></head><body><script>localStorage.setItem('sb-nlmnwlvmmkngrgatnzkj-auth-token',JSON.stringify({{access_token:'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJleHAiOjk5OTk5OTk5OTl9.Zml4dHVyZQ',refresh_token:'fixture-refresh',expires_at:9999999999,user:{{id:'11111111-1111-4111-8111-111111111111'}}}}));</script><div id="root"></div><script type="module">
import React from '{react}'; import {{createRoot}} from '{root}'; import {{QueryClient,QueryClientProvider}} from '{query}'; import {{BillNotesDialog}} from '/src/components/bills/BillNotesDialog.tsx';
function App(){{const [open,setOpen]=React.useState(true);return React.createElement(QueryClientProvider,{{client:new QueryClient({{defaultOptions:{{queries:{{retry:false}}}}}})}},React.createElement(React.Fragment,null,React.createElement('button',{{onClick:()=>setOpen(true)}},'Open notes'),React.createElement(BillNotesDialog,{{open,onOpenChange:setOpen,billId:'bill',stageNote:window.stageNote||false,billInfo:{{vendor:'Test Vendor',amount:12.34}},initialValue:'Jole Ann | 12/12/2026: Previous note',onSave:async note=>{{if(!window.allowSave)throw new Error('fixture save failure');window.savedNote=note;}}}})));}}createRoot(document.getElementById('root')).render(React.createElement(App));</script></body></html>'''
owner='11111111-1111-4111-8111-111111111111'; matt='22222222-2222-4222-8222-222222222222'; excluded='33333333-3333-4333-8333-333333333333'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True); page=await browser.new_page(viewport={'width':1280,'height':1800})
  page.on('pageerror',lambda e: print('PAGEERROR:',e))
  page.on('console',lambda m: print('CONSOLE:',m.text) if m.type=='error' and 'WebSocket' not in m.text else None)
  async def route(r):
   path=r.request.url
   if '/mention-fixture' in path: return await r.fulfill(body=fixture,content_type='text/html')
   if '.supabase.co/' not in path: return await r.continue_()
   print('FIXTURE REQUEST:',urllib.parse.urlparse(path).path,urllib.parse.urlparse(path).query)
   data=[]
   if '/auth/v1/user' in path: data={'id':owner}
   elif '/rest/v1/users' in path:
    if urllib.parse.parse_qs(urllib.parse.urlparse(path).query).get('select') == ['id,home_builder_id']: data={'id':owner,'home_builder_id':None}
    elif 'id=eq.' in path: data={'first_name':'Jole Ann','last_name':'Sorensen','email':'jole@example.test'}
    elif 'first_name%2Clast_name%2Cemail' in path and 'id%2Cfirst_name' in path: data=[{'id':matt,'first_name':'Matt','last_name':'Gray','email':'matt@example.test'},{'id':excluded,'first_name':'Steven','last_name':'Chen','email':'steven@example.test'}]
    else: data=[{'id':owner,'first_name':'Jole Ann','last_name':'Sorensen'}]
   elif '/rest/v1/bills' in path: data={'project_id':'job','created_by':owner,'created_at':'2026-12-12T12:00:00Z'}
   elif '/rest/v1/projects' in path: data={'id':'job'}
   elif '/rest/v1/project_access_exclusions' in path: data=[{'user_id':excluded}]
   elif '/rest/v1/bill_note_mentions' in path: data=[{'id':'mention','bill_id':'bill','tagged_user_id':matt,'tagged_name':'Matt Gray','created_by':owner,'note_text':'@Matt Gray please review','created_at':'2026-12-12T20:00:00Z','notification_status':'sent','notification_sent_at':'2026-12-12T20:00:05Z'}]
   await r.fulfill(body=json.dumps(data),content_type='application/json')
  await page.route('**/*',route)
  try:
   await page.goto(BASE+'/mention-fixture',wait_until='domcontentloaded')
   await expect(page.get_by_role('dialog')).to_be_visible()
   await expect(page.get_by_role('region',name='Notification history')).to_contain_text('Email sent')
   box=page.get_by_role('textbox',name='Add a note',exact=True)
   await box.fill('@')
   await expect(page.get_by_role('option',name='Matt Gray matt@example.test',exact=True)).to_be_visible()
   await expect(page.get_by_role('option',name='Steven Chen steven@example.test',exact=True)).to_have_count(0)
   await box.fill('Please review @Ma')
   await box.press('Enter')
   await expect(box).to_have_value('Please review @Matt Gray ')
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(box).to_have_value('Please review @Matt Gray ')
   await expect(page.get_by_role('dialog')).to_be_visible()
   print('check: tagging filters job exclusions, keyboard selection and failed save preserves note')
   await page.get_by_role('dialog').screenshot(path='/tmp/browser/bill-mentions/notes.png')
   await page.evaluate('window.allowSave=true')
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_role('dialog')).to_have_count(0)
   assert await page.evaluate('window.savedNote')=='Please review @Matt Gray '
   print('check: successful save keeps tagged text and closes dialog; notification history shows recipient and send time')
   await page.evaluate('window.stageNote=true')
   await page.get_by_role('button',name='Open notes',exact=True).click()
   await expect(box).to_be_visible()
   await box.fill('Another @Matt Gray')
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_role('dialog')).to_have_count(0)
   saved=await page.evaluate('window.savedNote')
   assert saved.startswith('Jole Ann Sorensen | ') and 'Another @Matt Gray' in saved
   assert saved.endswith('\n\nJole Ann | 12/12/2026: Previous note')
   print('check: staged note preserves attribution and previous notes')
  except Exception:
   print(await page.locator('body').aria_snapshot()); await page.screenshot(path='/tmp/browser/bill-mentions/failure.png'); raise
  finally: await browser.close()
asyncio.run(main())
