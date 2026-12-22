import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path(__file__).parent
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  page.on('pageerror',lambda e:print('PAGEERROR:',e))
  page.on('console',lambda m:m.type=='error' and print('CONSOLE ERROR:',m.text))
  async def mock(r):
   url=r.request.url
   rows=[]
   if '/accounts' in url: rows=[{'id':'bank','code':'1010','name':'Checking','type':'asset','subtype':'bank','is_active':True,'is_default_bank':True,'parent_id':None}]
   if 'application/vnd.pgrst.object+json' in r.request.headers.get('accept',''):rows=rows[0] if rows else None
   await r.fulfill(body=json.dumps(rows),content_type='application/json')
  await page.route('**/rest/v1/**',mock)
  index=await (await page.request.get('http://localhost:8080/')).text()
  scripts=''.join(re.findall(r'<script type="module" src="/@oj/[^"]+"></script>',index))
  main_src=await (await page.request.get('http://localhost:8080/src/main.tsx')).text()
  css=re.search(r'import "([^"]+index.css[^"]*)"',main_src).group(1)
  html='<html><head>'+scripts+'<script type="module">import "'+css+'";</script></head><body><div id="fixture">Fixture</div></body></html>'
  await page.route('http://localhost:8080/pay-summary-fixture',lambda r:r.fulfill(body=html,content_type='text/html'))
  try:
   await page.goto('http://localhost:8080/pay-summary-fixture',wait_until='domcontentloaded')
   await expect(page.get_by_text('Fixture',exact=True)).to_be_visible()
   src=await (await page.request.get('http://localhost:8080/src/hooks/useProjectPaymentAccounts.ts')).text()
   react=re.search(r'from "([^"]+react__oj_named[^"]+)"',src).group(1)
   query=re.search(r'from "([^"]+tanstack_react-query[^"]+)"',src).group(1)
   dom=re.search(r'from "([^"]+react-dom_client[^"]+)"',main_src).group(1)
   router_src=await (await page.request.get('http://localhost:8080/src/components/transactions/ReconcileAccountsContent.tsx')).text()
   router=re.search(r'from "([^"]+react-router-dom[^"]+)"',router_src).group(1)
   await page.evaluate('''async ({react,query,dom,router})=>{
    const R=await import(react),{createRoot}=await import(dom),{QueryClient,QueryClientProvider}=await import(query);
    const {PayBillDialog}=await import('/src/components/PayBillDialog.tsx');
    const {MemoryRouter}=await import(router);
    const {AuthProvider}=await import('/src/hooks/useAuth.tsx'),{ImpersonationProvider}=await import('/src/contexts/ImpersonationContext.tsx');
    const h=R.createElement,root=createRoot(document.getElementById('fixture')),qc=new QueryClient({defaultOptions:{queries:{retry:false}}});
    window.showBills=(bills)=>root.render(h(QueryClientProvider,{client:qc},h(MemoryRouter,null,h(ImpersonationProvider,null,h(AuthProvider,null,h(PayBillDialog,{open:true,onOpenChange:()=>{},bills,onConfirm:()=>{}}))))));
   }''',{'react':react,'query':query,'dom':dom,'router':router})
   bill={'id':'partial','vendor_id':'vendor','bill_date':'2026-12-22','total_amount':10670.65,'amount_paid':9500,'reference_number':'369552','companies':{'company_name':'Soil Consultants Engineering'}}
   await page.evaluate('(b)=>window.showBills(b)',bill)
   dlg=page.get_by_role('dialog',name='Pay Bill',exact=True)
   await expect(dlg.get_by_text('Original Bill:',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('$10,670.65',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('Previously Paid:',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('-$9,500.00',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('Remaining Balance:',exact=True)).to_be_visible()
   await expect(dlg.get_by_label('Payment Amount *',exact=True)).to_have_value('1170.65')
   await dlg.get_by_label('Payment Amount *',exact=True).fill('170.65')
   await expect(dlg.get_by_text('After payment:',exact=False)).to_contain_text('$1,000.00')
   await page.screenshot(path=str(OUT/'single.png'))
   print('PASS: Nob Hill invoice shows original, previous payment and remaining balance; payment preview unchanged')
   other=dict(bill,id='unpaid',total_amount=200,amount_paid=0,reference_number='UNPAID')
   credit=dict(bill,id='credit',total_amount=-500,amount_paid=350,reference_number='CREDIT')
   await page.evaluate('(b)=>window.showBills(b)',[bill,other,credit])
   dlg=page.get_by_role('dialog',name='Pay 3 Bills',exact=True)
   await expect(dlg.get_by_text('Previously Paid:',exact=True)).to_have_count(1)
   await expect(dlg.get_by_text('Previously Applied:',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('Original Credit:',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('$350.00',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('-$150.00',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('$1,220.65',exact=True)).to_be_visible()
   await expect(dlg.get_by_text('$200.00',exact=True)).to_be_visible()
   await page.screenshot(path=str(OUT/'multiple.png'))
   print('PASS: multi-bill selection preserves prior payments, partial credits, unpaid rows and net total')
  except Exception:
   print(await page.locator('body').aria_snapshot())
   await page.screenshot(path=str(OUT/'failure.png'))
   raise
  await browser.close()
asyncio.run(main())
