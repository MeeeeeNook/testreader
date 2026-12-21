import type {ReactNode} from 'react';

export function AdminCatalogGate({ready,error,retrying,onRetry,children}:{
 ready:boolean;error:string;retrying:boolean;onRetry:()=>void;children:ReactNode;
}) {
 if(ready)return <>{children}</>;
 if(!error||retrying)return <section className="studio-empty" role="status">Loading the complete Admin catalog…</section>;
 return <section className="studio-callout" role="alert">
   <h1>Admin catalog unavailable</h1>
   <p>The public library may still be available, but it does not include drafts, archived tests or Trash. Catalog edits, restores, deletions and exports are paused until the complete Admin catalog loads.</p>
   <p>{error}</p>
   <button type="button" className="studio-secondary" onClick={onRetry}>Retry Admin catalog</button>
 </section>;
}
