export function profiles(config){
 if(Array.isArray(config.profiles))return config.profiles;
 const old=config.binding;
 return old?.avatar?[{binding:old,localThemes:Array.isArray(config.localThemes)?config.localThemes:[],enabled:config.enabled!==false,lastMode:null}]:[];
}
export function getProfile(config,avatar){
 return avatar?profiles(config).find(x=>x?.binding?.avatar===avatar):undefined;
}
export function putProfile(config,profile){
 if(!profile?.binding?.avatar)throw Error('角色绑定无效');
 const existing=profiles(config);
 return [...existing.filter(x=>x?.binding?.avatar!==profile.binding.avatar),profile];
}
export function nextMode(binding,active,lastMode){
 if(active===binding.dayTheme)return 'night';
 if(active===binding.nightTheme)return 'day';
 return lastMode==='night'?'night':'day';
}
