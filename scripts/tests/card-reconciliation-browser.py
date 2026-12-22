import asyncio,json,os,re
from pathlib import Path
from urllib.parse import unquote
from playwright.async_api import async_playwright,expect
expect.set_options(timeout=15000)
OWNER='2653aba8-d154-4301-99bf-77d559492e19'
JOB='dfad3ec5-8955-4377-9c73-6c465f9941f8'
OUT=Path(__file__).parent
accounts=[{'id':'cc','code':'2150.05','name':'CC: US Bank - 7423','type':'liability','subtype':'credit_card','parent_id':None,'project_id':JOB,'is_active':True,'owner_id':OWNER}]
def line(i,credit,debit,kind='credit_card'):
 return {'id':'line-'+i,'journal_entry_id':'je-'+i,'credit':credit,'debit':debit,'project_id':JOB,'reconciled':False,'reconciliation_id':None,'journal_entries':{'id':'je-'+i,'entry_date':'2026-11-19','description':i,'source_type':kind,'source_id':i}}
lines=[line('Gas',100,0),line('Return',0,29),line('AutoPay',0,67,'check')]
cards=[{'id':'Gas','vendor':'Falcon Fuel','reconciled':False,'reconciliation_id':None},{'id':'Return','vendor':'Avemco','reconciled':False,'reconciliation_id':None}]
draft=[];writes=[]
# EMPTY=1: a statement with no activity, where the balance simply carries over.
EMPTY=os.environ.get('EMPTY')=='1'
BEGIN=-31.68 if EMPTY else 10017.65
if EMPTY: lines=[];cards=[]
history=[{'id':'oct','bank_account_id':'cc','project_id':JOB,'statement_date':'2026-10-31','statement_ending_balance':BEGIN,'statement_beginning_balance':0,'status':'completed','difference':0}]
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  page.on('console',lambda m:m.type=='error' and print('CONSOLE ERROR',m.text))
  async def mock(route):
   url=unquote(route.request.url);m=route.request.method;rows=[]
   if '/auth/v1/user' in url:
    await route.fulfill(status=200,body=json.dumps({'id':OWNER,'email':'fixture@example.test','aud':'authenticated','user_metadata':{}}),content_type='application/json');return
   if '/bank_reconciliations?' in url:
    if m=='DELETE':
     history[:]=[r for r in history if r['id']!='nov'];draft.clear();rows=[]
    elif m in ['POST','PATCH']:
     v=route.request.post_data_json;v=v[0] if isinstance(v,list) else v;writes.append(('rec',v));draft[:]=[dict(v,id='nov')];rows=draft
     if v.get('status')=='completed': history.insert(0,draft[0])
    elif 'id=eq.nov' in url: rows=draft
    elif 'status=eq.in_progress' in url: rows=[r for r in draft if r['status']=='in_progress']
    elif 'status=eq.completed' in url: rows=history
    else: rows=history+draft
   elif '/journal_entry_lines?' in url:
    if m=='PATCH':
     v=route.request.post_data_json;writes.append(('ledger',v,url));rows=[]
     for l in lines:
      if l['id'] in url or 'reconciliation_id=eq.nov' in url: l.update(v)
    elif 'journal_entries!inner' in url: rows=[l for l in lines if 'reconciliation_id=eq.nov' not in url or l.get('reconciliation_id')=='nov']
   elif '/credit_cards?' in url:
    if m=='PATCH':
     v=route.request.post_data_json;writes.append(('card',v,url));rows=[]
     for c in cards:
      if 'id=eq.'+c['id'] in url or 'reconciliation_id=eq.nov' in url:c.update(v)
    else: rows=cards
   elif '/credit_card_lines?' in url: rows=[
     {'credit_card_id':'Gas','amount':100,'account_id':'a1','cost_code_id':None,'project_lots':None},
     {'credit_card_id':'Return','amount':29,'account_id':None,'cost_code_id':'c1','project_lots':None}]
   elif '/cost_codes?' in url and 'id=in.' in url: rows=[{'id':'c1','code':'6100','name':'Insurance'}]
   elif '/checks?' in url and 'select=id,pay_to' in url: rows=[{'id':'AutoPay','pay_to':'US Bank','bank_account_id':'bank'}]
   elif '/accounts?' in url and 'select=id,code,name' in url and 'id=in.' in url: rows=[{'id':'bank','code':'1015.1','name':'Checking'},{'id':'a1','code':'8270','name':'Auto Expense'}]
   elif '/accounts?' in url: rows=accounts
   elif '/users?' in url: rows=[{'id':OWNER,'role':'owner','confirmed':True,'home_builder_id':None}]
   elif '/user_roles?' in url: rows=[{'role':'owner'}]
   elif '/project_default_bank_accounts?' in url: rows=[{'account_id':'cc'}]
   elif '/projects?' in url: rows=[{'id':JOB,'address':'Office','owner_id':OWNER}]
   elif '/rpc/get_reconciliation_defaults' in url: rows=[{'mode':'completed','beginning_balance':BEGIN,'statement_date':'2026-10-31'}]
   if 'application/vnd.pgrst.object+json' in route.request.headers.get('accept',''): rows=rows[0] if rows else None
   await route.fulfill(status=201 if m=='POST' else 200,body=json.dumps(rows),content_type='application/json')
  await page.route('**/rest/v1/**',mock);await page.route('**/auth/v1/**',mock)
  index=await (await page.request.get('http://localhost:8080/')).text()
  scripts=''.join(re.findall(r'<script type="module" src="/@oj/[^"]+"></script>',index))
  main_source=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
  css=re.search(r'import "([^"]+index.css[^"]*)"',main_source).group(1)
  html='<html><head>'+scripts+'<script type="module">import "'+css+'";</script></head><body><div id="root">Fixture</div></body></html>'
  await page.route('http://localhost:8080/card-fixture',lambda r:r.fulfill(body=html,content_type='text/html'))
  await page.goto('http://localhost:8080/card-fixture',wait_until='domcontentloaded')
  await expect(page.get_by_text('Fixture',exact=True)).to_be_visible()
  src=await (await page.request.get('http://localhost:8080/src/components/transactions/ReconcileAccountsContent.tsx')).text()
  react=re.search(r'from "([^"]+react__oj_named[^"]+)"',src).group(1)
  query=re.search(r'from "([^"]+tanstack_react-query[^"]+)"',src).group(1)
  router=re.search(r'from "([^"]+react-router-dom[^"]+)"',src).group(1)
  dom=re.search(r'from "([^"]+react-dom_client[^"]+)"',main_source).group(1)
  await page.evaluate(r'''async ({react,query,dom,router,job})=>{
    const React=await import(react),{createRoot}=await import(dom),{QueryClient,QueryClientProvider}=await import(query),{MemoryRouter}=await import(router);
    localStorage.setItem('reconciliation_bank_'+job,'cc');
    const {supabase}=await import('/src/integrations/supabase/client.ts');
    const enc=x=>btoa(JSON.stringify(x)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    const token=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub:'2653aba8-d154-4301-99bf-77d559492e19',exp:Math.floor(Date.now()/1000)+3600})+'.Zml4dHVyZQ';
    await supabase.auth.setSession({access_token:token,refresh_token:'fixture-only'});
    const {AuthProvider}=await import('/src/hooks/useAuth.tsx'),{ImpersonationProvider}=await import('/src/contexts/ImpersonationContext.tsx');
    const {ProjectAccountsTab}=await import('/src/components/ProjectAccountsTab.tsx'),{ReconcileAccountsContent}=await import('/src/components/transactions/ReconcileAccountsContent.tsx');
    const {Toaster}=await import('/src/components/ui/toaster.tsx'),{TooltipProvider}=await import('/src/components/ui/tooltip.tsx');
    const qc=new QueryClient({defaultOptions:{queries:{retry:false}}});
    document.getElementById('root').style.display='none';const node=document.createElement('div');document.body.appendChild(node);const h=React.createElement;
    createRoot(node).render(h(QueryClientProvider,{client:qc},h(MemoryRouter,null,h(ImpersonationProvider,null,h(AuthProvider,null,h(TooltipProvider,null,
      h('div',{'data-testid':'rec'},h(ReconcileAccountsContent,{projectId:job})),h(Toaster)))))));
  }''',{'react':react,'query':query,'dom':dom,'router':router,'job':JOB})
  rec=page.get_by_test_id('rec')
  try:
   if EMPTY:
    await expect(rec.get_by_label('Beginning Balance',exact=True)).to_have_value('-31.68')
    await rec.get_by_label('Ending Balance',exact=True).fill('-31.68')
    await rec.get_by_role('button',name='Continue',exact=True).click()
    await expect(rec.get_by_text('No unreconciled transactions found for this account.',exact=True)).to_be_visible()
    await expect(rec.get_by_text('Calculated Ending Balance:',exact=True).locator('..')).to_have_text('Calculated Ending Balance:-$31.68')
    await expect(rec.get_by_text('Difference:',exact=True).locator('..')).to_contain_text('$0.00')
    await page.screenshot(path=str(OUT/'empty.png'))
    await rec.get_by_role('button',name='Finish Reconciliation',exact=True).click()
    await expect(page.get_by_text('Reconciliation Completed',exact=True).filter(visible=True)).to_be_visible()
    assert any(w[0]=='rec' and w[1].get('status')=='completed' and w[1]['difference']==0 and w[1]['checked_transaction_ids']==[] and w[1]['statement_ending_balance']==-31.68 for w in writes),writes
    print('PASS: a statement with no activity finishes with the beginning balance carried over')
    await browser.close();return
   await expect(rec.get_by_label('Beginning Balance',exact=True)).to_have_value('10017.65')
   await expect(rec.get_by_text('Enter the amount owed exactly as the statement shows it (for example, 44034.11).',exact=True)).to_have_count(0)
   await rec.get_by_label('Ending Balance',exact=True).fill('10021.65')
   await rec.get_by_role('button',name='Continue',exact=True).click()
   await expect(rec.get_by_role('heading',name='Outstanding Charges',exact=True)).to_be_visible()
   await expect(rec.get_by_role('heading',name='Outstanding Payments & Refunds',exact=True)).to_be_visible()
   await expect(rec.get_by_text('Falcon Fuel',exact=True).filter(visible=True)).to_be_visible()
   await expect(rec.get_by_text('Avemco',exact=True).filter(visible=True)).to_be_visible()
   await expect(rec.get_by_text('US Bank',exact=True).filter(visible=True)).to_be_visible()
   for label,account in [('Falcon Fuel','8270: Auto Expense'),('Avemco','6100: Insurance'),('US Bank','1015.1: Checking')]:
    row=rec.get_by_role('row').filter(has_text=label)
    await expect(row).to_contain_text(account)
    await row.get_by_role('checkbox').click()
    await expect(row.get_by_role('checkbox')).to_be_checked()
   summary=rec.get_by_text('Calculated Ending Balance:',exact=True).locator('..')
   await expect(summary).to_have_text('Calculated Ending Balance:$10,021.65')
   await expect(rec.get_by_text('Plus: Charges Cleared (1):',exact=True)).to_be_visible()
   await expect(rec.get_by_text('Minus: Payments & Refunds Cleared (2):',exact=True)).to_be_visible()
   await expect(rec.get_by_text('Difference:',exact=True).locator('..')).to_contain_text('$0.00')
   print('PASS: actual reconciliation screen lists card charges, refunds and payments with signed cent-exact totals')
   await page.screenshot(path=str(OUT/'reconciliation.png'))
   # Finish uses the real mutation path, with writes restricted to mocked network routes.
   await rec.get_by_role('button',name='Finish Reconciliation',exact=True).click()
   await expect(page.get_by_text('Reconciliation Completed',exact=True).filter(visible=True)).to_be_visible()
   assert any(w[0]=='rec' and w[1].get('status')=='completed' and w[1]['difference']==0 and set(w[1]['checked_transaction_ids'])=={'Gas','Return','line-AutoPay'} for w in writes),writes
   assert all(c['reconciled'] for c in cards),cards
   assert all(l['reconciled'] for l in lines),lines
   print('PASS: completion saves selected IDs and flags card headers plus the selected-account ledger sides')
   await rec.get_by_role('button',name='Show',exact=True).click()
   saved=rec.get_by_role('row').filter(has_text='11/30/2026')
   await saved.get_by_role('button',name='Open menu',exact=True).click()
   await page.get_by_role('menuitem',name='Review',exact=True).click()
   review=page.get_by_role('dialog').filter(has_text='Reconciliation Review')
   await expect(review.get_by_text('Falcon Fuel',exact=True)).to_be_visible()
   await expect(review.get_by_text('Avemco',exact=True)).to_be_visible()
   await expect(review.get_by_text('US Bank',exact=True)).to_be_visible()
   print('PASS: saved reconciliation review contains the same charges, payments and refunds')
   await page.keyboard.press('Escape')
   await expect(review).not_to_be_visible()
   await saved.get_by_role('button',name='Open menu',exact=True).click()
   await page.get_by_role('menuitem',name='Undo',exact=True).click()
   await page.get_by_role('alertdialog').get_by_role('button',name='Undo Reconciliation',exact=True).click()
   await expect(rec.get_by_text('1 reconciliation',exact=True)).to_be_visible()
   assert all(not c['reconciled'] for c in cards),cards
   assert all(not l['reconciled'] for l in lines),lines
   print('PASS: undo clears card-header and ledger flags and retains the previous completed month')
  except Exception:
   print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
  await browser.close()
asyncio.run(main())
