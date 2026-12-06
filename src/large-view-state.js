// A cached all-layer view also represents "below" at maximum height, once
// effectiveLayerMode has normalized the request. Never reuse a stale result
// or a detail window whose replacement did not commit.
export function largeViewKey(options){return options?JSON.stringify({...options,layer:options.mode==='all'?0:options.layer}):null;}
export function canReuseLargeView(committed,options,result,detail,{busy=false,refining=false}={}){
 return !busy&&!refining&&!!committed&&!!result&&committed.key===largeViewKey(options)&&committed.resultId===result.id&&committed.detailId===(detail?.id??null);
}
