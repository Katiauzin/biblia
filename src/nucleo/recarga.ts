/**
 * Roda no <head>. Quem abre o app no instante em que uma versão nova entra no ar pode receber a página da antiga, e uma
 * peça dela já não existe no servidor. Abrir de novo traz a versão nova. Só uma vez por minuto, para não ficar abrindo sem parar.
 * Sem internet também vale, se o app está guardado no aparelho: na troca de versão, a página pode ser da antiga e as peças já serem da nova.
 */
export const RECARGA = `(function(){addEventListener('error',function(e){var t=e.target,u=t&&(t.tagName==='SCRIPT'?t.src:t.tagName==='LINK'&&t.rel==='stylesheet'?t.href:'');if(!u||u.indexOf('/_next/static/')<0||navigator.onLine===false&&!(navigator.serviceWorker&&navigator.serviceWorker.controller))return;try{var k='graoagrao.recarga',n=Date.now();if(n-Number(sessionStorage.getItem(k))<6e4)return;sessionStorage.setItem(k,String(n))}catch(x){return}location.reload()},true)})()`
