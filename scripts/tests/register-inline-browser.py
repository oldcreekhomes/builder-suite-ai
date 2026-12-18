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
  header={'id':'card1','owner_id':OWNER,'transaction_date':'2026-10-21','vendor':'Falcon Fuel','amount':100,'credit_card_account_id':'bank1','project_id':JOB,'reconciled':False,'transaction_type':'purchase'}
  lines=[{'id':'line1','credit_card_id':'card1','line_number':1,'account_id':OLD,'cost_code_id':None,'project_id':JOB,'lot_id':None,'amount':75,'memo':'Gas'}, {'id':'line2','credit_card_id':'card1','line_number':2,'account_id':OLD,'cost_code_id':None,'project_id':JOB,'lot_id':None,'amount':25,'memo':'Other'}]
  async def mock(route):
   url=route.request.url
   rows=[]
   if '/rpc/update_register_field' in url:
    v=route.request.post_data_json;calls.append(v)
    field=v['p_field']; val=v['p_value']; line=next(l for l in lines if l['id']==v['p_line_id'])
    if val=='Fail':
     await route.fulfill(status=400,body='{"message":"Test save rejected"}',content_type='application/json');return
    if field=='amount': line['amount']=float(val);header['amount']=sum(l['amount'] for l in lines)
    elif field=='description': line['memo']=val
    elif field=='name': header['vendor']=val
    elif field=='date': header['transaction_date']=val
    await route.fulfill(status=200,body='null',content_type='application/json');return
   if '/rpc/update_transaction_category' in url:
    v=route.request.post_data_json;calls.append(v)
    next(l for l in lines if l['id']==v['p_line_id'])['account_id']=v['p_account_id']
    await route.fulfill(status=200,body='null',content_type='application/json');return
   if '/auth/v1/user' in url:
    await route.fulfill(status=200,body=json.dumps({'id':OWNER,'email':'fixture@example.test','aud':'authenticated','user_metadata':{}}),content_type='application/json');return
   if '/rpc/get_current_user_home_builder_info' in url: rows=[{'home_builder_id':OWNER}]
   elif '/journal_entry_lines?' in url:
    rows=[{'id':'ledger1','memo':lines[0]['memo'],'debit':0,'credit':header['amount'],'account_id':'bank1','reconciled':False,'project_id':JOB,'journal_entries':{'id':'entry1','entry_date':header['transaction_date'],'description':'Fuel','source_type':'credit_card','source_id':'card1','created_at':'2026-10-21T00:00:00Z','is_reversal':False}}]
   elif '/credit_card_lines?' in url: rows=lines
   elif '/credit_cards?' in url: rows=[dict(header,credit_card_lines=lines)]
   elif '/user_roles?' in url: rows=[{'role':'owner'}]
   elif '/user_notification_preferences?' in url: rows=[{'id':'prefs','user_id':OWNER,'can_access_transactions':True,'can_edit_bills':True}]
   elif '/users?' in url: rows=[{'id':OWNER,'role':'owner','confirmed':True,'home_builder_id':None}]
   elif '/accounts?' in url: rows=[] if 'project_id=eq.' in url else accounts
   elif '/cost_codes?' in url: rows=[{'id':'code1','code':'1010','name':'Site Work'}]
   if 'application/vnd.pgrst.object+json' in route.request.headers.get('accept',''): rows=rows[0] if rows else None
   await route.fulfill(status=200,body=json.dumps(rows),content_type='application/json')
  await page.route('**/rest/v1/**',mock);await page.route('**/auth/v1/**',mock)
  try:
   index=await (await page.request.get('http://localhost:8080/')).text()
   scripts=''.join(re.findall(r'<script type="module" src="/@oj/[^"]+"></script>',index))
   main_source=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
   css=re.search(r'import "([^"]+index.css[^"]*)"',main_source).group(1)
   html='<html><head>'+scripts+'<script type="module">import "'+css+'";</script></head><body><div id="root">Register fixture</div></body></html>'
   await page.route('http://localhost:8080/register-fixture',lambda r:r.fulfill(body=html,content_type='text/html'))
   await page.goto('http://localhost:8080/register-fixture',wait_until='domcontentloaded')
   await expect(page.get_by_text('Register fixture',exact=True)).to_be_visible()
   source=await (await page.request.get('http://localhost:8080/src/components/accounting/InlineRegisterCell.tsx')).text()
   react=re.search(r'from "([^"]+react__oj_named[^"]+)"',source).group(1)
   query=re.search(r'from "([^"]+tanstack_react-query[^"]+)"',source).group(1)
   dom=re.search(r'from "([^"]+react-dom_client[^"]+)"',main_source).group(1)
   await page.evaluate(r'''async ({react,query,dom,accounts})=>{
    const React=await import(react),{createRoot}=await import(dom),{QueryClient,QueryClientProvider}=await import(query);
    const {supabase}=await import('/src/integrations/supabase/client.ts');
    const enc=x=>btoa(JSON.stringify(x)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    const token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:'2653aba8-d154-4301-99bf-77d559492e19',exp:Math.floor(Date.now()/1000)+3600})+'.Zml4dHVyZQ';
    await supabase.auth.setSession({access_token:token,refresh_token:'fixture-only'});
    const {AuthProvider}=await import('/src/hooks/useAuth.tsx'),{ImpersonationProvider}=await import('/src/contexts/ImpersonationContext.tsx');
    const {AccountDetailDialog}=await import('/src/components/accounting/AccountDetailDialog.tsx'),{Toaster}=await import('/src/components/ui/toaster.tsx');
    const {TooltipProvider}=await import('/src/components/ui/tooltip.tsx');
    const {UniversalFilePreviewProvider}=await import('/src/components/files/UniversalFilePreviewProvider.tsx');
    const qc=new QueryClient({defaultOptions:{queries:{retry:false}}});qc.setQueryData(['accounts'],accounts);window.qc=qc;
    document.getElementById('root').style.display='none';const node=document.createElement('div');document.body.appendChild(node);const h=React.createElement;
    createRoot(node).render(h(QueryClientProvider,{client:qc},h(ImpersonationProvider,null,h(AuthProvider,null,h(TooltipProvider,null,h(UniversalFilePreviewProvider,null,h(AccountDetailDialog,{open:true,onOpenChange:()=>{},accountId:'bank1',accountCode:'2150.05',accountName:'CC: US Bank - 7423',accountType:'liability',projectId:'dfad3ec5-8955-4377-9c73-6c465f9941f8'})),h(Toaster))))));
   }''',{'react':react,'query':query,'dom':dom,'accounts':accounts})
   await expect(page.get_by_role('button',name='Edit Description',exact=True)).to_be_visible()
   await expect(page.get_by_role('columnheader',name='Invoice #',exact=True)).to_have_count(0)
   for name in ['Edit Date','Edit Name','Edit Account / Category','Edit Description','Edit Amount']:
    await expect(page.get_by_role('button',name=name,exact=True)).to_be_visible()
   print('PASS: actual register has all five editable fields and no invoice column')
   await page.get_by_role('button',name='Edit Description',exact=True).click()
   await expect(page.get_by_role('heading',name='Transaction Details',exact=True)).to_have_count(0)
   await page.get_by_role('textbox',name='New description',exact=True).fill('Fuel for truck')
   await page.get_by_role('textbox',name='New description',exact=True).press('Enter')
   await expect(page.get_by_role('button',name='Edit Description',exact=True)).to_have_text('Fuel for truck')
   assert calls[-1]['p_value']=='Fuel for truck' and calls[-1]['p_expected']=='Gas'
   print('PASS: description saves with Enter without opening Transaction Details')
   await page.get_by_role('button',name='Edit Name',exact=True).click()
   await page.get_by_role('textbox',name='New name',exact=True).fill('Fuel Vendor')
   await page.get_by_role('textbox',name='New name',exact=True).press('Enter')
   await expect(page.get_by_role('button',name='Edit Name',exact=True)).to_have_text('Fuel Vendor')
   print('PASS: name saves and register refreshes')
   await page.get_by_role('button',name='Edit Amount',exact=True).click()
   await page.get_by_role('textbox',name='New amount',exact=True).fill('80.12')
   await page.get_by_role('textbox',name='New amount',exact=True).press('Enter')
   await expect(page.get_by_role('button',name='Edit Amount',exact=True)).to_contain_text('105.12')
   assert lines[1]['amount']==25 and calls[-1]['p_line_id']=='line1'
   print('PASS: split amount saves and updates total without changing other split')
   await page.get_by_role('button',name='Edit Date',exact=True).click()
   await page.get_by_role('textbox',name='Transaction date',exact=True).fill('10/22/2026')
   await page.get_by_role('textbox',name='Transaction date',exact=True).press('Tab')
   await expect(page.get_by_role('button',name='Edit Date',exact=True)).to_have_text('10/22/2026')
   print('PASS: chosen date saves automatically')
   await page.get_by_role('button',name='Edit Account / Category',exact=True).click()
   await page.get_by_role('combobox',name='Allocation',exact=True).click()
   await page.get_by_role('option',name='1. 8270 - Office Supplies · $80.12',exact=True).click()
   await page.get_by_placeholder('Search account',exact=True).fill('8420')
   await page.get_by_role('button',name='8420 - Car - Gas',exact=True).click()
   await expect(page.get_by_role('button',name='Edit Account / Category',exact=True)).to_contain_text('8420 - Car - Gas')
   print('PASS: category saves on selection directly from register')
   await page.get_by_role('button',name='Edit Name',exact=True).click()
   await page.get_by_role('textbox',name='New name',exact=True).fill('Fail')
   await page.get_by_role('textbox',name='New name',exact=True).press('Enter')
   await expect(page.get_by_text('Test save rejected',exact=True).filter(visible=True)).to_be_visible()
   await expect(page.get_by_role('textbox',name='New name',exact=True)).to_have_value('Fail')
   await expect(page.get_by_role('button',name='Edit Name',exact=True)).to_have_text('Fuel Vendor')
   await page.get_by_role('button',name='Cancel',exact=True).click()
   print('PASS: failed save retains input and does not change register')
   await page.screenshot(path=str(ROOT/'register.png'))
   header['reconciled']=True
   await page.evaluate("window.qc.invalidateQueries({queryKey:['account-transactions']})")
   await expect(page.get_by_role('button',name='Edit Amount',exact=True)).to_have_count(0)
   await expect(page.get_by_role('button',name='Edit Description',exact=True)).to_have_count(0)
   print('PASS: reconciled register hides editable controls')
  except Exception:
   print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
  await browser.close()
asyncio.run(main())
