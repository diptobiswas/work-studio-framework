// Cove's offline diffuse probe baker. No scene coordinates, room IDs, or UVs.
// Input triangles carry diffuse reflectance and emission. Coordinates are metres.
// Output is two linear RGBA volumes plus a higher-density contact map at grade.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <thread>
#include <vector>
using namespace std;
using V = float __attribute__((ext_vector_type(3)));
using Q = float __attribute__((ext_vector_type(4)));
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V unit(V v){return v/sqrtf(max(1e-30f,dot(v,v)));}
V cross(V a,V b){return a.yzx*b.zxy-a.zxy*b.yzx;}
V lo(V a,V b){return V{min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V hi(V a,V b){return -lo(-a,-b);}
struct Face { V a,u,v,n,center; float diffuse,emission; };
struct Node { V low,high; int begin,end,left=-1,right=-1,axis=0; };
struct Hit { int id=-1; float distance=1e5f; };
struct Scene {
  vector<Node> nodes;
  vector<Face> faces;
  int build(int start,int end) {
    V a=1e6f,b=-a,c=a,d=b;
    for(int i=start;i<end;i++){
      auto &f=faces[i];
      a=lo(a,f.a+lo(V(0),lo(f.u,f.v)));
      b=hi(b,f.a+hi(V(0),hi(f.u,f.v)));
      c=lo(c,f.center); d=hi(d,f.center);
    }
    int id=nodes.size();
    nodes.push_back({a,b,start,end});
    if(end-start>6){
      V span=d-c;
      int axis=span.y>span.x?1:0;
      if(span.z>span[axis])axis=2;
      int mid=(start+end)/2;
      nth_element(faces.begin()+start,faces.begin()+mid,faces.begin()+end,
        [axis](const Face& i,const Face& j){return i.center[axis]<j.center[axis];});
      int l=build(start,mid),r=build(mid,end);
      nodes[id].left=l;nodes[id].right=r;nodes[id].axis=axis;
    }
    return id;
  }
  Hit ray(V p,V dir,float far=1e4f) const {
    V inv=1.f/(dir+1.e-10f);
    Hit best{-1,far};
    int stack[48]={},n=1;
    while(n){
      const auto& cell=nodes[stack[--n]];
      auto a=(cell.low-p)*inv,b=(cell.high-p)*inv;
      V near=lo(a,b),away=hi(a,b);
      if(max(max(near.x,near.y),max(near.z,.0004f))>min(min(away.x,away.y),min(away.z,best.distance)))continue;
      if(cell.left>=0){
        bool forward=dir[cell.axis]>0;
        stack[n++]=forward?cell.right:cell.left;
        stack[n++]=forward?cell.left:cell.right;
      }else for(int j=cell.begin;j<cell.end;j++){
        const auto &f=faces[j];
        V q=cross(dir,f.v),t=p-f.a;
        float det=dot(f.u,q);
        if(fabsf(det)<1e-10f)continue;
        float x=dot(t,q)/det;
        if(x<0||x>1)continue;
        V r=cross(t,f.u);
        float y=dot(dir,r)/det;
        if(y<0||x+y>1)continue;
        float dist=dot(f.v,r)/det;
        if(dist>.0004f&&dist<best.distance)best={j,dist};
      }
    }
    return best;
  }
};

// Orthographic visibility for next-event estimation at millions of hits.
// Rasterize from each key direction once, even when the building has curved walls.
struct Sun {
  static constexpr int dim=1024;
  V key,u,v;
  vector<float> depth;
  void setup(const Scene& scene,V direction,float width) {
    key=unit(direction);
    u=unit(cross(key,V{0,0,1}))*dim/width;
    v=unit(cross(key,u))*dim/width;
    depth.assign(dim*dim,-1e5f);
    for(auto& f:scene.faces){
      float x=dot(u,f.a)+dim*.5f,y=dot(v,f.a)+dim*.5f;
      float ux=dot(u,f.u),uy=dot(v,f.u),vx=dot(u,f.v),vy=dot(v,f.v);
      float det=ux*vy-uy*vx;
      if(fabsf(det)<.00001f)continue;
      int x0=max(0,int(x+min(0.f,min(ux,vx)))),x1=min(dim-1,int(x+max(0.f,max(ux,vx))));
      int y0=max(0,int(y+min(0.f,min(uy,vy)))),y1=min(dim-1,int(y+max(0.f,max(uy,vy))));
      float base=dot(f.a,key),dz=dot(f.u,key),dw=dot(f.v,key);
      for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
        float a=((i+.5f-x)*vy-(j+.5f-y)*vx)/det,b=((j+.5f-y)*ux-(i+.5f-x)*uy)/det;
        if(a<0||b<0||a+b>1)continue;
        float& z=depth[j*dim+i];
        z=max(z,base+a*dz+b*dw);
      }
    }
  }
  float lit(V p,V n)const{
    float ndl=dot(n,key);
    if(ndl<=0)return 0;
    int x=int(dot(u,p)+dim*.5f),y=int(dot(v,p)+dim*.5f);
    if(x<0||x>=dim||y<0||y>=dim)return ndl;
    return (dot(p,key)+.028f/max(.25f,ndl)>=depth[y*dim+x])?ndl:0;
  }
};

int workers=4;
template<typename F>void parallel(int count,F work){
  vector<thread> pool;
  for(int i=0;i<workers;i++)pool.emplace_back([&,i](){
    for(int j=i;j<count;j+=workers)work(j);
  });
  for(auto& t:pool)t.join();
}
float rnd(uint32_t& seed){seed=1664525u*seed+1013904223u;return float(seed>>8)/16777216.f;}
V point(const float *a){return V{a[0],a[1],a[2]};}
uint8_t packValue(float x){return uint8_t(255*clamp(x,0.f,1.f)+.5f);}

int main(int argc,char** argv){
  if(argc!=3)return 1;
  ifstream in(argv[1],ios::binary);
  float config[20];
  if(!in.read((char*)config,sizeof(config)))return 2;
  const int X=config[0],Y=config[1],Z=config[2],rays=config[3];
  V origin=point(config+4);
  float pitch=config[7];
  workers=clamp(int(config[8]),1,8);
  const int contacts=int(config[9]);
  if(X<2||Y<2||Z<2||X>256||Y>128||Z>256||rays<8||rays>192||pitch<=0||contacts<1||contacts>8)return 3;
  Scene scene;
  float tri[11];
  while(in.read((char*)tri,sizeof(tri))){
    V a=point(tri),u=point(tri+3)-a,v=point(tri+6)-a,n=cross(u,v);
    if(dot(n,n)>1e-16f)scene.faces.push_back({a,u,v,unit(n),a+(u+v)/3,tri[9],tri[10]});
  }
  if(scene.faces.empty())return 4;
  scene.build(0,scene.faces.size());
  Sun suns[3];
  for(int j=0;j<3;j++)suns[j].setup(scene,point(config+10+j*3),config[19]);
  const int count=X*Y*Z;
  // For each spherical sample cache where light came from. Reuse this sparse
  // graph for further diffuse scattering instead of re-traversing the BVH.
  struct Edge {int address;float weight;};
  vector<Edge> edges(size_t(count)*rays);
  vector<int> degree(count);
  vector<Q> first(count),next(count),light(count),sky(count);
  auto addr=[&](int x,int y,int z){return x+X*(y+Y*z);};
  auto nearest=[&](V p){
    V cell=(p-origin)/pitch;
    return addr(clamp(int(cell.x),0,X-1),clamp(int(cell.y),0,Y-1),clamp(int(cell.z),0,Z-1));
  };
  parallel(Z,[&](int z){
    for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
      int i=addr(x,y,z);
      const V pos=origin+pitch*V{x+.5f,y+.5f,z+.5f};
      uint32_t seed=uint32_t(i+1)*2654435761u;
      float phase=6.283185f*rnd(seed);
      Q sun=0,ambient=0;
      int hits=0;
      for(int k=0;k<rays;k++){
        float t=2.f*(k+rnd(seed))/rays-1.f,r=sqrtf(1-t*t),angle=phase+2.39996323f*k;
        V dir={cosf(angle)*r,t,sinf(angle)*r};
        auto hit=scene.ray(pos,dir);
        if(hit.id<0){
          // Zeroth and first moments of the visible sky hemisphere.
          float w=t>0?.7f+.3f*t:.095f;
          ambient+=Q{1.f,dir.x,dir.y,dir.z}*w;
          continue;
        }
        auto& f=scene.faces[hit.id];
        V n=dot(dir,f.n)<0?f.n:-f.n;
        V p=pos+hit.distance*dir;
        sun+=Q{f.diffuse*suns[0].lit(p,n),f.diffuse*suns[1].lit(p,n),f.diffuse*suns[2].lit(p,n),f.emission};
        int neighbor=nearest(p+n*(pitch*.66f));
        edges[i*rays+hits++]={neighbor,f.diffuse/float(rays)};
      }
      sky[i]=ambient/float(rays);
      first[i]=light[i]=sun/float(rays);
      degree[i]=hits;
    }
  });
  // Two more Lambertian transfers beyond directly sunlit surfaces.
  for(int bounce=0;bounce<2;bounce++){
    parallel(Z,[&](int z){
      for(int i=addr(0,0,z);i<addr(0,0,z+1);i++){
        Q sum=first[i];
        for(int j=0;j<degree[i];j++){
          auto edge=edges[i*rays+j];
          sum+=light[edge.address]*edge.weight;
        }
        next[i]=sum;
      }
    });
    light.swap(next);
  }
  vector<uint8_t> pixels(count*8+X*Z*contacts*contacts);
  // Smooth noise only among probes with similar sky visibility.
  for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
    int i=addr(x,y,z);
    Q a=0,b=0;float total=0;
    for(int h=max(0,z-1);h<=min(Z-1,z+1);h++)
      for(int j=max(0,y-1);j<=min(Y-1,y+1);j++)
        for(int k=max(0,x-1);k<=min(X-1,x+1);k++){
          int n=addr(k,j,h);
          float delta=sky[i].x-sky[n].x;
          float w=(1.f+(x==k))*(1.f+(j==y))*(1.f+(z==h))/(1.f+delta*delta*210.f);
          a+=sky[n]*w;b+=light[n]*w;total+=w;
        }
    a/=total;b/=total;
    for(int j=0;j<4;j++){
      pixels[4*i+j]=packValue(j==0?a.x*1.65f:.5f+a[j]*1.85f);
      pixels[4*(count+i)+j]=packValue(sqrtf(b[j]*(j==3?1.8f:2.2f)));
    }
  }
  parallel(Z*contacts,[&](int z){
    for(int x=0;x<X*contacts;x++){
      V pos=origin+V{(x+.5f)*pitch/contacts,.0f,(z+.5f)*pitch/contacts};
      pos.y=.023f;
      uint32_t seed=(z*X*contacts+x)*2654435761u;
      float ao=0,phase=rnd(seed)*6.283185f;
      int samples=max(12,rays/2);
      for(int j=0;j<samples;j++){
        float r=(j+.5f)/samples,a=phase+2.39996323f*j;
        float d=scene.ray(pos,V{sqrtf(r)*cosf(a),sqrtf(1.f-r),sqrtf(r)*sinf(a)},1.35f).distance;
        ao+=d/(d+.24f);
      }
      pixels[count*8+z*X*contacts+x]=packValue(ao/samples*1.17778f);
    }
  });
  ofstream out(argv[2],ios::binary);
  out.write((const char*)pixels.data(),pixels.size());
  return out?0:5;
}
