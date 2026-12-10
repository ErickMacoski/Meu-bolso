'use strict';
const $ = id => document.getElementById(id);
const transactionForm = $('transactionForm');
const transactionList = $('transactionList');
const monthFilter = $('monthFilter');
const searchInput = $('searchInput');
const typeFilter = $('typeFilter');
const dateInput = $('date');
// Mantém a mesma chave da versão 1.0 para reaproveitar os registros existentes.
const STORAGE_KEY = 'meuBolsoTransactions';
let storageReadable = true;
let transactions = loadTransactions();
let editingId = null;
const currency = new Intl.NumberFormat('pt-BR', {style:'currency',currency:'BRL'});
const timers = new Map();

function localDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function validTransaction(t) {
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !t.id ||
      typeof t.description !== 'string' || !t.description.trim() ||
      !['receita','despesa'].includes(t.type) || typeof t.value !== 'number' ||
      !Number.isFinite(t.value) || t.value <= 0 || !Number.isSafeInteger(Math.round(t.value*100)) ||
      typeof t.category !== 'string' || !t.category.trim() ||
      typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) return false;
  const d = new Date(t.date+'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === t.date;
}
function storageStatus(text, error=false) {
  $('storageStatus').textContent = text;
  $('storageStatus').classList.toggle('error',error);
}
function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const data = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(data) || !data.every(validTransaction)) throw new Error('Dados inválidos');
    return data;
  } catch (error) {
    storageReadable = false;
    storageStatus('Não foi possível ler os registros. Os dados originais não serão sobrescritos. Verifique o navegador.',true);
    return [];
  }
}
function saveTransactions(next) {
  if (!storageReadable) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    transactions = next;
    storageStatus('Registros salvos automaticamente neste navegador.');
    return true;
  } catch (error) {
    storageStatus('Não foi possível salvar. Verifique o espaço ou as permissões do navegador.',true);
    return false;
  }
}
function showMessage(id, text, type='success') {
  const el = $(id);
  el.textContent = text;
  el.className = `message ${type}`;
  clearTimeout(timers.get(id));
  if (type === 'success') timers.set(id,setTimeout(()=>{ el.textContent=''; el.className='message'; },5000));
}
function getMonthlyTransactions() {
  return transactions.filter(t=>t.date.slice(0,7)===monthFilter.value);
}
function renderSummary(monthly) {
  const income = monthly.filter(t=>t.type==='receita').reduce((s,t)=>s+Math.round(t.value*100),0);
  const expense = monthly.filter(t=>t.type==='despesa').reduce((s,t)=>s+Math.round(t.value*100),0);
  $('totalIncome').textContent=currency.format(income/100);
  $('totalExpense').textContent=currency.format(expense/100);
  $('totalBalance').textContent=currency.format((income-expense)/100);
  $('balanceCard').classList.toggle('negative',income<expense);
}
function normalize(text) { return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(); }
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent=text;
  if (className) el.className=className;
  return el;
}
function renderTransactions(resetScroll=false) {
  const monthly=getMonthlyTransactions();
  const query=normalize(searchInput.value.trim());
  const filtered=monthly.filter(t=> (typeFilter.value==='todos'||t.type===typeFilter.value) && normalize(`${t.description} ${t.category}`).includes(query)).sort((a,b)=>b.date.localeCompare(a.date));
  const oldScroll=transactionList.scrollTop;
  while (transactionList.firstChild) transactionList.removeChild(transactionList.firstChild);
  $('transactionCount').textContent=filtered.length===monthly.length ? `${monthly.length} registro${monthly.length===1?'':'s'}` : `${filtered.length} de ${monthly.length} registros`;
  if (!filtered.length) transactionList.append(element('p',monthly.length?'Nenhuma movimentação encontrada.':'Nenhuma movimentação neste mês. Adicione a primeira!','empty-state'));
  for (const t of filtered) {
    const item=element('div',undefined,'transaction-item');
    const info=element('div',undefined,'transaction-info');
    info.append(element('h3',t.description),element('p',`Categoria: ${t.category}`),element('p',`Tipo: ${t.type==='receita'?'Receita':'Despesa'}`),element('p',`Data: ${t.date.split('-').reverse().join('/')}`));
    const value=element('div',undefined,'transaction-value');
    const remove=element('button','Excluir','delete-btn');
    remove.type='button';
    remove.setAttribute('aria-label',`Excluir ${t.description}`);
    remove.addEventListener('click',()=>deleteTransaction(t.id));
    const edit=element('button','Editar','edit-btn');
    edit.type='button';
    edit.addEventListener('click',()=>startEdit(t));
    const actions=element('div',undefined,'item-actions');
    actions.append(edit,remove);
    value.append(element('strong',`${t.type==='receita'?'+':'-'} ${currency.format(t.value)}`,t.type),actions);
    item.append(info,value);
    transactionList.append(item);
  }
  transactionList.scrollTop=resetScroll?0:oldScroll;
  renderSummary(monthly);
}
transactionForm.addEventListener('submit',event=>{
  event.preventDefault();
  const value=Number($('value').value);
  const t={id:editingId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,description:$('description').value.trim(),type:$('type').value,value:Math.round(value*100)/100,category:$('category').value,date:dateInput.value};
  if (!validTransaction(t)) return showMessage('formMessage','Preencha todos os campos corretamente.','error');
  const wasEditing=editingId!==null;
  const next=wasEditing?transactions.map(old=>old.id===editingId?t:old):[...transactions,t];
  if (!saveTransactions(next)) return showMessage('formMessage','Não foi possível salvar a movimentação.','error');
  monthFilter.value=t.date.slice(0,7);
  searchInput.value=''; typeFilter.value='todos';
  resetForm();
  renderTransactions(true);
  showMessage('formMessage',wasEditing?'Movimentação atualizada com sucesso!':'Movimentação cadastrada com sucesso!');
});
function resetForm() {
  editingId=null; transactionForm.reset(); dateInput.value=localDate();
  $('formTitle').textContent='Nova movimentação';
  $('submitBtn').textContent='+ Adicionar movimentação';
  $('cancelEdit').hidden=true;
}
function startEdit(t) {
  editingId=t.id;
  $('description').value=t.description; $('type').value=t.type; $('value').value=t.value;
  if (!Array.from($('category').options).some(o=>o.value===t.category)) {
    const option=element('option',t.category); option.value=t.category; $('category').append(option);
  }
  $('category').value=t.category; dateInput.value=t.date;
  $('formTitle').textContent='Editar movimentação'; $('submitBtn').textContent='Salvar alterações';
  $('cancelEdit').hidden=false; $('description').focus();
  transactionForm.scrollIntoView({block:'nearest',behavior:'smooth'});
}
$('cancelEdit').addEventListener('click',resetForm);
function deleteTransaction(id) {
  if (!confirm('Tem certeza que deseja excluir esta movimentação?')) return;
  if (!saveTransactions(transactions.filter(t=>t.id!==id))) return showMessage('formMessage','Não foi possível excluir a movimentação.','error');
  if (editingId===id) resetForm();
  renderTransactions(); showMessage('formMessage','Movimentação excluída com sucesso!');
}
monthFilter.addEventListener('change',()=>{if (!monthFilter.value) monthFilter.value=localDate().slice(0,7); renderTransactions(true);});
searchInput.addEventListener('input',()=>renderTransactions(true));
typeFilter.addEventListener('change',()=>renderTransactions(true));
$('exportBtn').addEventListener('click',()=>{
  if (!storageReadable) return showMessage('backupMessage','Não foi possível acessar os dados originais para exportar.','error');
  const blob=new Blob([JSON.stringify({app:'Meu Bolso',version:2,transactions},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=element('a'); a.href=url; a.download=`meu-bolso-backup-${localDate()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  showMessage('backupMessage','Backup gerado. Guarde o arquivo baixado em segurança.');
});
$('importBtn').addEventListener('click',()=>$('backupFile').click());
$('backupFile').addEventListener('change',async event=>{
  const file=event.target.files[0]; event.target.value=''; if (!file) return;
  try {
    const data=JSON.parse(await file.text());
    const incoming=Array.isArray(data)?data:(data && data.app==='Meu Bolso'?data.transactions:null);
    if (!Array.isArray(incoming)||!incoming.every(validTransaction)) throw new Error('Backup inválido');
    const ids=new Set(transactions.map(t=>t.id));
    const added=[];
    for (const t of incoming) { if (!ids.has(t.id)) { added.push(t); ids.add(t.id); } }
    if (!added.length) return showMessage('backupMessage','Nenhum registro novo para importar.');
    if (!confirm(`Importar ${added.length} registro(s) novo(s), sem apagar os atuais?`)) return;
    if (!saveTransactions([...transactions,...added])) return showMessage('backupMessage','Não foi possível salvar o backup importado.','error');
    renderTransactions(true); showMessage('backupMessage',`${added.length} registro(s) importado(s).`);
  } catch (error) { showMessage('backupMessage','Arquivo inválido. Selecione um backup JSON do Meu Bolso.','error'); }
});
monthFilter.value=localDate().slice(0,7);
dateInput.value=localDate();
renderTransactions();
