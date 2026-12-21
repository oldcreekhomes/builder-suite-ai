import asyncio,json,re
from playwright.async_api import async_playwright,expect
OWNER='2653aba8-d154-4301-99bf-77d559492e19'
JOB='dfad3ec5-8955-4377-9c73-6c465f9941f8'
def acct(i,code,name,typ,sub,parent=None,proj=None): return {'id':i,'code':code,'name':name,'type':typ,'subtype':sub,'parent_id':parent,'project_id':proj,'is_active':True,'owner_id':OWNER}
accounts=[acct('p1015','1015','Capital One','asset','bank'),acct('chk','1015.1','Capital One - Checking','asset','bank','p1015',JOB),
 acct('clr','1030','Clearing','asset',None),acct('p2150','2150','XYZ Credit Card','liability','credit_card'),
 acct('cc','2150.05','CC: US Bank - 7423','liability','credit_card','p2150',JOB),acct('exp','8270','Office Supplies','expense',None)]
settings=[]
upserts=[]
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  async def mock(route):
   url=route.request.url; m=route.request.method; rows=[]
   if '/auth/v1/user' in url:
    await route.fulfill(status=200,body=json.dumps({'id':OWNER,'email':'fixture@example.test','aud':'authenticated','user_metadata':{}}),content_type='application/json');return
   if '/project_account_reconcile_settings' in url:
    if m=='POST':
     v=route.request.post_data_json; v=v if isinstance(v,list) else [v]
     for r in v:
      upserts.append(r); settings[:]=[s for s in settings if s['account_id']!=r['account_id']]+[{'account_id':r['account_id'],'reconcile':r['reconcile']}]
     await route.fulfill(status=201,body='[]',content_type='application/json');return
    rows=settings
   elif '/accounts?' in url or url.endswith('/accounts'):
    if m=='POST':
     v=route.request.post_data_json; a=acct('new1',v['code'],v['name'],v['type'],v['subtype'],v['parent_id'],JOB); accounts.append(a)
     await route.fulfill(status=201,body=json.dumps({'id':'new1'}),content_type='application/json');return
    rows=accounts if 'project_id.eq.' in url else [a for a in accounts if not a['project_id']]
   elif '/users?' in url: rows=[{'id':OWNER,'role':'owner','confirmed':True,'home_builder_id':None}]
   elif '/user_roles?' in url: rows=[{'role':'owner'}]
   elif '/projects?' in url: rows=[{'id':JOB,'address':'Office','owner_id':OWNER}]
   elif '/rpc/' in url: rows=[]
   if 'application/vnd.pgrst.object+json' in route.request.headers.get('accept',''): rows=rows[0] if rows else None
   await route.fulfill(status=200,body=json.dumps(rows),content_type='application/json')
  await page.route('**/rest/v1/**',mock);await page.route('**/auth/v1/**',mock)
  index=await (await page.request.get('http://localhost:8080/')).text()
  scripts=''.join(re.findall(r'<script type="module" src="/@oj/[^"]+"></script>',index))
  main_source=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
  css=re.search(r'import "([^"]+index.css[^"]*)"',main_source).group(1)
  html='<html><head>'+scripts+'<script type="module">import "'+css+'";</script></head><body><div id="root">Fixture</div></body></html>'
  await page.route('http://localhost:8080/reconcile-fixture',lambda r:r.fulfill(body=html,content_type='text/html'))
  await page.goto('http://localhost:8080/reconcile-fixture',wait_until='domcontentloaded')
  await expect(page.get_by_text('Fixture',exact=True)).to_be_visible()
  src=await (await page.request.get('http://localhost:8080/src/components/transactions/ReconcileAccountsContent.tsx')).text()
  react=re.search(r'from "([^"]+react__oj_named[^"]+)"',src).group(1)
  query=re.search(r'from "([^"]+tanstack_react-query[^"]+)"',src).group(1)
  router=re.search(r'from "([^"]+react-router-dom[^"]+)"',src).group(1)
  dom=re.search(r'from "([^"]+react-dom_client[^"]+)"',main_source).group(1)
  await page.evaluate(r'''async ({react,query,dom,router,job})=>{
    const React=await import(react),{createRoot}=await import(dom),{QueryClient,QueryClientProvider}=await import(query),{MemoryRouter}=await import(router);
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
      h('div',{'data-testid':'coa'},h(ProjectAccountsTab,{projectId:job})),h('div',{'data-testid':'rec'},h(ReconcileAccountsContent,{projectId:job})),h(Toaster)))))));
  }''',{'react':react,'query':query,'dom':dom,'router':router,'job':JOB})
  coa=page.get_by_test_id('coa'); rec=page.get_by_test_id('rec')
  try:
   await expect(coa.get_by_role('checkbox',name='Reconcile 1015.1 - Capital One - Checking',exact=True)).to_be_checked()
   await expect(coa.get_by_role('checkbox',name='Reconcile 2150.05 - CC: US Bank - 7423',exact=True)).to_be_checked()
   await expect(coa.get_by_role('checkbox',name='Reconcile 1030 - Clearing',exact=True)).not_to_be_checked()
   await expect(coa.get_by_role('checkbox',name='Reconcile 8270 - Office Supplies',exact=True)).to_have_count(0)
   print('PASS: bank and card accounts start checked; other balance sheet accounts unchecked; expenses have no box')
   picker=rec.get_by_role('combobox').first
   await picker.click()
   opts=page.get_by_role('option')
   await expect(opts).to_have_text(['1015 - Capital One (has sub-accounts)','1015.1 - Capital One - Checking','2150 - XYZ Credit Card (has sub-accounts)','2150.05 - CC: US Bank - 7423'])
   print('PASS: dropdown lists job-only checking and card accounts')
   await page.keyboard.press('Escape')
   await coa.get_by_role('checkbox',name='Reconcile 1030 - Clearing',exact=True).click()
   await expect(coa.get_by_role('checkbox',name='Reconcile 1030 - Clearing',exact=True)).to_be_checked()
   await coa.get_by_role('checkbox',name='Reconcile 2150.05 - CC: US Bank - 7423',exact=True).click()
   await expect(coa.get_by_role('checkbox',name='Reconcile 2150.05 - CC: US Bank - 7423',exact=True)).not_to_be_checked()
   await picker.click()
   await expect(page.get_by_role('option')).to_have_text(['1015 - Capital One (has sub-accounts)','1015.1 - Capital One - Checking','1030 - Clearing','2150 - XYZ Credit Card'])
   await page.keyboard.press('Escape')
   print('PASS: checking adds an account to the dropdown and unchecking removes it')
   await coa.get_by_role('button',name='Add Account').click()
   dlg=page.get_by_role('dialog')
   await dlg.get_by_label('Account Code').fill('1040.1')
   await dlg.get_by_label('Account Name').fill('Escrow at Title Co')
   await dlg.get_by_label('Account Type').click(); await page.get_by_role('option',name='Asset',exact=True).click()
   await expect(dlg.get_by_role('checkbox',name='Reconcile?',exact=True)).not_to_be_checked()
   await dlg.get_by_label('Subtype').click(); await page.get_by_role('option',name='Bank',exact=True).click()
   await expect(dlg.get_by_role('checkbox',name='Reconcile?',exact=True)).to_be_checked()
   await dlg.get_by_label('Subtype').click(); await page.get_by_role('option',name='None',exact=True).click()
   await dlg.get_by_role('checkbox',name='Reconcile?',exact=True).click()
   await dlg.get_by_role('button',name='Add Account',exact=True).click()
   await expect(dlg).to_have_count(0)
   assert upserts[-1]=={'project_id':JOB,'account_id':'new1','reconcile':True},upserts[-1]
   await picker.click()
   await expect(page.get_by_role('option',name='1040.1 - Escrow at Title Co',exact=True)).to_be_visible()
   print('PASS: Add Account asks Reconcile?, follows Bank automatically, and the new account appears in the dropdown')
   await page.screenshot(path='/tmp/browser/reconcile-setting/shot.png')
  except Exception as e:
   print(await page.locator('body').aria_snapshot()); raise
  await browser.close()
asyncio.run(main())
