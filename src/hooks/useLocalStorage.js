import {useState,useCallback} from "react";
export function readStoredValue(key,initial,storage){try{const store=storage||window.localStorage;const item=store.getItem(key);return item===null?initial:JSON.parse(item);}catch{return initial;}}
export function writeStoredValue(key,value,storage){try{const store=storage||window.localStorage;store.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
export function useLocalStorage(key,initial){const[storedValue,setStoredValue]=useState(()=>readStoredValue(key,initial));const setValue=useCallback(value=>{setStoredValue(previous=>{const next=typeof value==="function"?value(previous):value;writeStoredValue(key,next);return next;});},[key]);return[storedValue,setValue];}
