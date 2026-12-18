import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).parent
OWNER='2653aba8-d154-4301-99bf-77d559492e19'
JOB='dfad3ec5-8955-4377-9c73-6c465f9941f8'
OLD='99915adc-3941-4add-ac63-3b056876a356'
GAS='35af3c1f-3958-4e4c-8d17-30f875432a96'
accounts=[{'id':OLD,'code':'8270','name':'Office Supplies','type':'expense','is_active':True,'parent_id':None},{'id':GAS,'code':'8420','name':'Car - Gas','type':'expense','is_active':True,'parent_id':None}]
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  page.on('console',lambda m: print('CONSOLE',m.text) if m.type=='error' or m.text.startswith('Fixture session error:') else None)
  calls=[]
  async def mock(route):
   url=route.request.url
   if False: print('fixture lookup')
   if '/rpc/update_transaction_category' in url:
    calls.append(route.request.post_data_json)
    await route.fulfill(status=200,body='null',content_type='application/json');return
   rows=[]
   if '/auth/v1/user' in url:
    await route.fulfill(status=200,body=json.dumps({'id':OWNER,'email':'fixture@example.test','aud':'authenticated','user_metadata':{}}),content_type='application/json');return
   if '/rpc/get_current_user_home_builder_info' in url: rows=[{'home_builder_id':OWNER}]
   elif '/credit_card_lines?' in url:
    rows=[{'id':'line1','credit_card_id':'card1','line_number':1,'account_id':OLD,'cost_code_id':None,'project_id':JOB,'lot_id':None,'amount':75,'memo':'Gas'}, {'id':'line2','credit_card_id':'card1','line_number':2,'account_id':OLD,'cost_code_id':None,'project_id':JOB,'lot_id':None,'amount':25,'memo':'Other'}]
   elif '/user_roles?' in url: rows=[{'role':'owner'}]
   elif '/user_notification_preferences?' in url: rows=[{'id':'prefs','user_id':OWNER,'can_access_transactions':True,'can_edit_bills':True}]
   elif '/users?' in url: rows=[{'id':OWNER,'role':'owner','confirmed':True,'home_builder_id':None}]
   elif '/accounts?' in url: rows=[] if 'project_id=eq.' in url else accounts
   elif '/cost_codes?' in url: rows=[{'id':'code1','code':'1010','name':'Site Work'}]
   await route.fulfill(status=200,body=json.dumps(rows),content_type='application/json')
  await page.route('**/rest/v1/**',mock)
  await page.route('**/auth/v1/**',mock)
  try:
   index=await (await page.request.get('http://localhost:8080/')).text()
   scripts=''.join(re.findall(r'<script type="module" src="/@oj/[^"]+"></script>',index))
   main_css=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
   css=re.search(r'import "([^"]+index.css[^"]*)"',main_css).group(1)
   html='<html><head>'+scripts+'<script type="module">import "'+css+'";</script></head><body><div id="root">Category fixture</div></body></html>'
   await page.route('http://localhost:8080/category-fixture',lambda r:r.fulfill(body=html,content_type='text/html'))
   await page.goto('http://localhost:8080/category-fixture',wait_until='domcontentloaded')
   await expect(page.get_by_text('Category fixture',exact=True)).to_be_visible()
   source=await (await page.request.get('http://localhost:8080/src/components/accounting/EditTransactionCategory.tsx')).text()
   react=re.search(r'from "([^"]+react__oj_named[^\"]+)"',source).group(1)
   query=re.search(r'from "([^"]+tanstack_react-query[^\"]+)"',source).group(1)
   main_source=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
   dom=re.search(r'from "([^"]+react-dom_client[^\"]+)"',main_source).group(1)
   await page.evaluate('''async ({react,query,dom,accounts})=>{
    const React=await import(react), {createRoot}=await import(dom),{QueryClient,QueryClientProvider}=await import(query);
    const {supabase}=await import('/src/integrations/supabase/client.ts');
    const enc=x=>btoa(JSON.stringify(x)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    const token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:'2653aba8-d154-4301-99bf-77d559492e19',exp:Math.floor(Date.now()/1000)+3600})+'.Zml4dHVyZQ';
    const result=await supabase.auth.setSession({access_token:token,refresh_token:'fixture-only'});console.log('Fixture session error:',result.error?.message||'none');
    const {EditTransactionCategory}=await import('/src/components/accounting/EditTransactionCategory.tsx');
    const {AuthProvider}=await import('/src/hooks/useAuth.tsx');
    const {ImpersonationProvider}=await import('/src/contexts/ImpersonationContext.tsx');
    const {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription}=await import('/src/components/ui/dialog.tsx');
    const {Toaster}=await import('/src/components/ui/toaster.tsx');
    const qc=new QueryClient({defaultOptions:{queries:{retry:false}}}); qc.setQueryData(['accounts'],accounts);
    document.getElementById('root').style.display='none';const node=document.createElement('div');document.body.appendChild(node);
    const h=React.createElement;
    const fixtureRoot=createRoot(node);fixtureRoot.render(h(QueryClientProvider,{client:qc},h(ImpersonationProvider,null,h(AuthProvider,null,
      h(Dialog,{open:true},h(DialogContent,null,h(DialogHeader,null,h(DialogTitle,null,'Edit Account / Category'),h(DialogDescription,null,'Category test')),
      h(EditTransactionCategory,{sourceType:'credit_card',sourceId:'card1',journalEntryId:'entry1',onClose:()=>{},onSaved:label=>{window.savedLabel=label}}))),h(Toaster)))));
    const {TransactionDetailDialog}=await import('/src/components/accounting/TransactionDetailDialog.tsx');
    const {UniversalFilePreviewProvider}=await import('/src/components/files/UniversalFilePreviewProvider.tsx');
    window.mountDetails=locked=>fixtureRoot.render(h(QueryClientProvider,{client:qc},h(ImpersonationProvider,null,h(AuthProvider,null,h(UniversalFilePreviewProvider,null,h(TransactionDetailDialog,{open:true,onOpenChange:()=>{},categoryLocked:locked,accountType:'liability',balance:75,transaction:{source_id:'card1',line_id:'ledger1',journal_entry_id:'entry1',date:'2026-10-21',memo:'Gas',description:'Gas',reference:'Falcon Fuel',accountDisplay:'8270 - Office Supplies',source_type:'credit_card',debit:0,credit:75,created_at:'2026-10-21T00:00:00Z',reconciled:false}})),h(Toaster))))); 
   }''',{'react':react,'query':query,'dom':dom,'accounts':accounts})
   await expect(page.get_by_role('combobox',name='Allocation',exact=True)).to_be_visible()
   await page.get_by_role('combobox',name='Allocation',exact=True).click()
   await page.get_by_role('option',name='1. 8270 - Office Supplies · $75.00',exact=True).click()
   await expect(page.get_by_role('button',name='Save',exact=True)).to_be_disabled()
   await page.get_by_placeholder('Search account',exact=True).fill('8420')
   await expect(page.get_by_role('button',name='8420 - Car - Gas',exact=True)).to_be_visible()
   await page.get_by_role('button',name='8420 - Car - Gas',exact=True).click()
   await expect(page.get_by_role('button',name='Save',exact=True)).to_be_enabled()
   await page.screenshot(path=str(ROOT/'account.png'))
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_text('Category Updated',exact=True).filter(visible=True)).to_be_visible()
   assert calls==[{'p_source_type':'credit_card','p_source_id':'card1','p_line_id':'line1','p_account_id':GAS,'p_cost_code_id':None}],calls
   print('PASS: single selected split saves its account only; typed text cannot save without selection')
   print('PASS: saved account shown immediately:',await page.evaluate('window.savedLabel'))
   await page.get_by_role('combobox',name='Category type',exact=True).click()
   await page.get_by_role('option',name='Cost Code',exact=True).click()
   await page.get_by_placeholder('Search cost code',exact=True).fill('1010')
   await page.get_by_role('button',name='1010 - Site Work',exact=True).click()
   await expect(page.get_by_role('button',name='Save',exact=True)).to_be_enabled()
   await page.get_by_role('button',name='Save',exact=True).click()
   await page.wait_for_function("window.savedLabel === '1010 - Site Work'")
   assert calls[-1]['p_cost_code_id']=='code1' and calls[-1]['p_account_id'] is None,calls
   print('PASS: cost-code selection saves mutually exclusive category IDs')
   await page.evaluate('window.mountDetails(false)')
   await page.get_by_role('button',name='Account category actions',exact=True).click()
   await page.get_by_role('menuitem',name='Edit Account / Category',exact=True).click()
   await expect(page.get_by_role('heading',name='Edit Account / Category',exact=True)).to_be_visible()
   await page.get_by_role('combobox',name='Allocation',exact=True).click()
   await page.get_by_role('option',name='1. 8270 - Office Supplies · $75.00',exact=True).click()
   await page.get_by_placeholder('Search account',exact=True).fill('8420')
   await page.get_by_role('button',name='8420 - Car - Gas',exact=True).click()
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_role('heading',name='Transaction Details',exact=True)).to_be_visible()
   await expect(page.get_by_role('dialog',name='Transaction Details',exact=True).get_by_text('8420 - Car - Gas',exact=True)).to_be_visible()
   await page.screenshot(path=str(ROOT/'details.png'))
   print('PASS: Transaction Details menu opens editor and shows saved account immediately')
   await page.evaluate('window.mountDetails(true)')
   await expect(page.get_by_role('button',name='Account category actions',exact=True)).to_have_count(0)
   print('PASS: locked Transaction Details hides category editing')
  except Exception:
   print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
  await browser.close()
asyncio.run(main())
