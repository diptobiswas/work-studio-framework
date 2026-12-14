// Mirage static diffuse transfer. Each column is one pavilion, each row a face.
// R = short-range cosine visibility, G = sky exposure, B = light from the artwork.
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iostream>
#include <thread>
#include <vector>
using namespace std;
using V = float __attribute__((ext_vector_type(3)));
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V unit(V v){return v/sqrtf(dot(v,v));}
V cross(V a,V b){return a.yzx*b.zxy-a.zxy*b.yzx;}
V low(V a,V b){return V{min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V high(V a,V b){return -low(-a,-b);}
struct Face {V a,b,c;};
struct Node {
  V lo,hi;
  int begin,end,left=-1,right=-1;
};
vector<Node> tree;
vector<Face> faces;
int build(int a,int b){
  V lo=V(1000),hi=-lo,centroidMin=V(1.e6f),centroidMax=-centroidMin;
  for(int k=a;k<b;k++){
    auto t=faces[k];lo=low(lo,low(t.a,low(t.b,t.c)));hi=high(hi,high(t.a,high(t.b,t.c)));
    V c=t.a+t.b+t.c;
    centroidMin=low(centroidMin,c);
    centroidMax=high(centroidMax,c);
  }
  int index=tree.size();
  tree.push_back({lo,hi,a,b});
  if(b-a>6){
    V span=centroidMax-centroidMin;
    int d=span.x>span.y?0:1;
    if(span[d]<span.z)d=2;
    int mid=(a+b)/2;
    nth_element(faces.begin()+a,faces.begin()+mid,faces.begin()+b,[d](Face i,Face j){
      return (i.a+i.b+i.c)[d]<(j.a+j.b+j.c)[d];
    });
    int l=build(a,mid),r=build(mid,b);
    tree[index].left=l;tree[index].right=r;
  }
  return index;
}
float trace(V p,V d,float limit=14.f,bool anyHit=false){
  V inv=1.f/(d+1.e-9f);
  int stack[64]={},count=1;
  while(count){
    const auto& node=tree[stack[--count]];
    V a=(node.lo-p)*inv,b=(node.hi-p)*inv,lo=low(a,b),hi=high(a,b);
    if(max(max(lo.x,lo.y),max(lo.z,0.f))>min(min(hi.x,hi.y),min(hi.z,limit)))continue;
    if(node.left>=0){stack[count++]=node.left;stack[count++]=node.right;continue;}
    for(int k=node.begin;k<node.end;k++){
      auto f=faces[k];V u=f.b-f.a,v=f.c-f.a,q=cross(d,v),t=p-f.a;
      float det=dot(u,q);
      if(fabsf(det)<1e-10f)continue;
      float x=dot(t,q)/det;if(x<0||x>1)continue;
      V r=cross(t,u);float y=dot(d,r)/det;if(y<0||x+y>1)continue;
      float dist=dot(v,r)/det;
      if(dist>.0005f&&dist<limit){
        if(anyHit)return dist;
        limit=dist;
      }
    }
  }
  return limit;
}
#if defined(LOUNGE)
#include "../rooms/kitchen/lounge.h"
#elif defined(CONTACT)
// Eighty horizontal slices per room, tiled ten across. Sample the surrounding
// solid angle over a short radius to capture shadows in folds and corners.
constexpr int columns=1;
unsigned char pixels[640*1120];
void contacts(int room,int layer){
  for(int z=0;z<80;z++)for(int x=0;x<112;x++){
    V p{(x-55.5f)*7.2f/112,(layer+.5f)*5.55f/80,(z+.5f)*5.5f/80-5.335f};
    float blocked=0;
    constexpr int samples=36;
    for(int j=0;j<samples;j++){
      float v=(j+.5f)*2/samples-1,r=sqrtf(1-v*v),a=j*2.3999632f;
      float t=trace(p,V{cosf(a)*r,v,sinf(a)*r},.65f);
      blocked+=(1-t/.65f)/(1+4*t);
    }
    int offset=((room*8+layer/10)*80+z)*1120+layer%10*112+x;
    pixels[offset]=roundf(255*(1-blocked/samples));
  }
}
#else
constexpr int sizePx=256, rays=56, columns=1;
unsigned char pixels[sizePx*columns*sizePx*6*3];
void row(int i,int side,int y){
  V N=0;N[side/2]=side%2?-1:1;
  V U=side<2?V{0,0,1}:V{1,0,0},W=cross(N,U);
  float v=(y+.5f)/sizePx;
  unsigned seed=4153*(side+1)+y;
  auto random=[&](){seed=1664525*seed+1013904223;return float(seed>>8)/16777216.f;};
  for(int x=0;x<sizePx;x++){
    float u=(x+.5f)/sizePx;
    V p=V{(u-.5f)*7.2f,5.55f*v,-5.33f};
    if(side<2)p=V{side?3.5965f:-3.5965f,5.55f*v,u*5.5f-5.335f};
    if(side==2||side==3)p=V{p.x,side==2?.0175f:5.5525f,v*5.5f-5.335f};
    if(side==5)p.z=-.167f;
    p+=N*.004f;
    float ao=0,sky=0,art=0;
    float phase=random()*6.283185f;
    for(int j=0;j<rays;j++){
      float phi=phase+2.3999632f*j,r=(j+random())/rays;
      V d=N*sqrtf(1-r)+sqrtf(r)*(cosf(phi)*U+sinf(phi)*W);
      float t=trace(p,d);
      ao+=1.f-1.f/(1.f+2.58f*t);
      if(t>13)sky+=.68f+.32f*d.y;
      if(j%4==0){
        V source{1.06f,1.54f,-3.65f};
        V line=source-p+V{random()-.5f,random()-.5f,random()-.5f}*.93f;
        float dist=sqrtf(dot(line,line));V dir=line/dist;
        if(trace(p,dir,dist)>=dist)art+=max(0.f,dot(N,dir))*2.5f/(1.f+.64f*dist*dist);
      }
    }
    int offset=((side*sizePx+y)*columns*sizePx+i*sizePx+x)*3;
    pixels[offset]=clamp(ao*255/rays,0.f,255.f);
    pixels[offset+1]=clamp(sky*620/rays,0.f,255.f);
    pixels[offset+2]=clamp(art*1020/rays,0.f,255.f);
  }
}
#endif
int main(int argc,char** argv){
  if(argc!=2)return 1;
  string path=argv[1];
  for(int i=0;i<columns;i++){
    faces.clear();tree.clear();
    ifstream mesh(path+"/hall"+to_string(i)+".bin",ios::binary);
    float tri[3][16];
    while(mesh.read((char*)tri,sizeof tri)){
      int material=tri[0][9];
      if(material==7||material==4||material==1||material==28)continue;
#ifdef LOUNGE
      if(material==35)continue;
#endif
      auto point=[&](int n){return V{tri[n][10],tri[n][11],tri[n][12]};};
      faces.push_back({point(0),point(1),point(2)});
    }
    if(faces.empty())return 2;
    build(0,faces.size());
    cerr<<"Hall "<<i+1<<" · "<<faces.size()<<" triangles"<<endl;
#ifdef LOUNGE
    if(!bakeLounge(path))return 3;
#elif defined(CONTACT)
    vector<thread> work;
    for(int k=0;k<5;k++)work.emplace_back([=](){
      for(int y=k;y<80;y+=5)contacts(i,y);
    });
    for(auto &worker:work)worker.join();
#else
    vector<thread> work;
    for(int k=0;k<5;k++)work.emplace_back([=](){
      for(int y=k;y<sizePx*6;y+=5)row(i,y/sizePx,y%sizePx);
    });
    for(auto &worker:work)worker.join();
#endif
  }
  ofstream output(path+"/transport.rgb",ios::binary);
  output.write((char*)pixels,sizeof pixels);
}
