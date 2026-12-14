layout(location=0) in vec3 p;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in vec2 joint;
uniform vec4 placements[CAPACITY];
uniform mat4 vp;
uniform float clock;
uniform vec3 eye;
uniform int layer;
out vec4 color;
out vec2 coord;
out float phase;

mat2 turn(float a){
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c);
}
void main(){
  vec4 placement=placements[gl_InstanceID];
  float seed=dot(placement.xy,vec2(2.91,1.75));
  float size=placement.w;
  vec3 q=p, n=normal;
  vec2 at=placement.xy;
  mat2 facing=turn(placement.z);
  float t=clock;
  vec3 ink=tint;
  float light=1.;
  phase=0.;
  coord=vec2(0.);
  if(layer==4){
    phase=clamp((clock-placement.z)/1.4,0.,1.);
    coord=p.xz;
    q.y=.003;
    q.xz*=.94;
    color=vec4(0.);
  }else if(layer==0 || layer==3){
    // Wake and neck use the very same pose, including the response to a visitor.
    float alert=1.-smoothstep(1.7,4.4,distance(eye.xz,at));
    float dip=(1.-alert)*smoothstep(.14,.87,sin(t*(.49+.08*cos(seed))+seed));
    float sway=.087*sin(seed+t*1.3)+.13*alert;
    mat2 neck=turn(-2.69*dip+sway*(1.-dip));
    vec2 breast=vec2(.19,.72);
    vec2 head=vec2(.298,1.382);
    vec2 delta=neck*(head-breast)+breast;
    if(layer==3){
      coord=p.xz;
      phase=fract(seed+t*.52);
      q.xz*=.94;
      q.y=.003;
      color=vec4(delta.x,dip,size,1.);
    }else if(joint.x==1.){
      q.xy=neck*(p.xy-breast)+breast;
      q.x+=.076*sin(3.14159*joint.y)*dip;
      n.xy=neck*n.xy;
    }else if(joint.x==2.){
      mat2 nod=turn(-1.73*dip+.16*sin(seed*7.+t*1.72));
      q.xy=delta+nod*(p.xy-head);
      n.xy=nod*n.xy;
      q.y=max(0.,q.y);
    }
    if(joint.x==1.||joint.x==2.){
      float twist=.32*sin(t*.86+seed)*(1.-dip);
      q.xz=turn(twist)*(q.xz-vec2(.19,0.))+vec2(.19,0.);
      n.xz=turn(twist)*n.xz;
    }
    // Feet alternate between a planted interval and a short transfer.
    // Ease the body between contacts while the hock folds backwards.
    float stride=t*(.71+.09*cos(seed))+seed;
    float travel=.216*sin(stride*.68);
    if(joint.x==4.){
      float offset=p.z<0.?1.:0.;
      float plant=floor((stride-offset)*.5)*2.+offset;
      float u=smoothstep(1.,2.,stride-plant);
      float foot=.216*mix(sin((plant+.5)*.68),sin((plant+2.5)*.68),u);
      float lower=1.-smoothstep(.04,.61,p.y);
      float lift=4.*u*(1.-u);
      q.x+=mix(travel,foot,lower)-lift*.053*(1.-abs(2.*lower-1.));
      q.y+=lower*.039*lift;
    }else q.x+=travel;
  }else if(layer==1){
    float a=(6.7*t-placement.x-10.)/38.;
    facing=turn(a);
    at=vec2(-6.,-9.)+facing*vec2(.0,-38.+placement.y);
    float beat=8.9*t+.42*sin(seed+t*.83)+seed;
    float lift=sin(beat);
    float glide=smoothstep(.6,.97,sin(.65*t+seed));
    if(joint.x==3.){
      float side=sign(p.z);
      float arm=.11+mix(.77*lift,.06,glide);
      float bend=mix(.46*sin(beat-.91)-.17,.08,glide);
      vec2 wrist=turn(arm)*vec2(min(.44,joint.y),0.);
      vec2 tip=turn(arm+bend)*vec2(max(0.,joint.y-.44),0.);
      q.y+=wrist.y+tip.y;
      q.z=side*(wrist.x+tip.x);
      n.zy=turn(side*(arm+bend*smoothstep(.3,.8,joint.y)))*n.zy;
    }
    q.yz=turn(.14+.097*sin(a*3.))*q.yz;
    q.y+=(9.65+placement.z+1.12*sin(a*2.+.6)-.042*lift*(1.-glide))/size;
  }
  q*=size;
  q.xz=at+facing*q.xz;
  n.xz=facing*n.xz;
  if(layer==2){
    vec2 away=at-eye.xz;
    float gust=.52+.38*sin(at.x*.8+at.y*1.37-1.67*t)+.10*sin(seed+3.26*t);
    vec2 push=away*max(0.,1.15-length(away));
    q.xz+=p.y*p.y*size*(vec2(.32,.12)*gust+push);
    q.y-=p.y*p.y*size*gust*gust*.05;
    light=.56+.53*smoothstep(.0,.63,p.y);
  }
  q.y+=BRINE;
  if(layer<3){
    vec3 dir=q-eye;
    float dist=length(dir);
    vec3 sun=normalize(vec3(-.32,.38,-.95));
    float rim=1.-abs(dot(n,normalize(dir)));
    float key=dot(n,sun);
    float trans=pow(max(0.,dot(normalize(dir),sun)),4.);
    light*=.83+.18*n.y+.24*key;
    vec3 c=ink*light+vec3(1.,.49,.21)*(.07+.24*trans)*rim*rim;
    if(layer==2)c+=vec3(1.,.63,.32)*p.y*(.22+.36*trans);
    float haze=1.-exp(-max(0.,dist-5.)*.009);
    color=vec4(mix(c,vec3(.968,.718,.694),haze),1.);
  }
  gl_Position=vp*vec4(q,1.);
}
