const print=console.log;
const gradient = {addColorStop(){}};
const c = new Proxy({}, {get:(obj,key)=>obj[key]??(['createLinearGradient','createRadialGradient'].includes(key)?()=>gradient:key==='createImageData'?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):(()=>{}))});
const elements = {};
const document = {body:{classList:{add(){},remove(){},toggle(){}}},
  createElement:()=>document.getElementById('new-canvas'),
  getElementById(id){
    return elements[id] ??= {open:false,listeners:{},classList:{toggle(){},add(){}},dataset:{},attributes:{},setAttribute(name,value){this.attributes[name]=String(value);if(name==='data-key')this.dataset.key=value;},getAttribute(name){return this.attributes[name]??null;},removeAttribute(name){delete this.attributes[name];},appendChild(el){elements[el.id]=el;},setPointerCapture(){},getContext:()=>c,
    addEventListener(name,fn){this.listeners[name]=fn;},getBoundingClientRect:()=>({width:1280,height:690,left:0,top:0}),
    showModal(){this.open=true;}, close(){this.open=false;}};
  }
};
const window={devicePixelRatio:1,listeners:{},addEventListener(name,fn){this.listeners[name]=fn;}};
const store=new Map();
const localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
const performance=
{now:()=>0};
const ResizeObserver=class{observe(){}};
class HTMLSelectElement{}
class HTMLInputElement{}
class HTMLButtonElement{}
const requestAnimationFrame=()=>{};




































