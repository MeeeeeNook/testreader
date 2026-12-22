import {useUiLanguage as useUiLocale} from "../services/i18n";
import type {ReactNode} from 'react';

export function AdminCatalogGate({ready,error,retrying,onRetry,children}:{
 ready:boolean;error:string;retrying:boolean;onRetry:()=>void;children:ReactNode;
}) {
 const {ui:tr}=useUiLocale();
 if(ready)return <>{children}</>;
 if(!error||retrying)return <section className="studio-empty" role="status">{tr("Loading the complete Admin catalog…")}</section>;
 return <section className="studio-callout" role="alert">
   <h1>{tr("Admin catalog unavailable")}</h1>
   <p>{tr("The public library may still be available, but it does not include drafts, archived tests or Trash. Catalog edits, restores, deletions and exports are paused until the complete Admin catalog loads.")}</p>
   <p>{error}</p>
   <button type="button" className="studio-secondary" onClick={onRetry}>{tr("Retry Admin catalog")}</button>
 </section>;
}
