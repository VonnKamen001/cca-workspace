const searchDialog = document.querySelector('#searchDialog');
const methodDialog = document.querySelector('#methodDialog');
const company = document.querySelector('#company');
const status = document.querySelector('#searchStatus');
document.querySelector('#start').addEventListener('click', () => { searchDialog.showModal(); company.focus(); });
document.querySelector('#method').addEventListener('click', () => methodDialog.showModal());
function showCompany() {
  const name = company.value.trim();
  if (!name) { company.value = ''; company.reportValidity(); return; }
  status.textContent = `${name} is your selected company. This is an interface preview; live company lookup, peer selection and financial data are not connected yet. No analysis has been generated.`;
}
document.querySelector('#searchForm').addEventListener('submit', event => { event.preventDefault(); showCompany(); });
document.querySelectorAll('[data-company]').forEach(button => button.addEventListener('click', () => { company.value = button.dataset.company; showCompany(); company.focus(); }));
[searchDialog, methodDialog].forEach(dialog => dialog.addEventListener('click', event => { const bounds = dialog.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close(); }));
