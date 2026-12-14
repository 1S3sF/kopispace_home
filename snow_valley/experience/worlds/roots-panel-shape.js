export const PANEL_SHAPE={cornerRadius:.16,thickness:.05,pitch:2*Math.PI/180,yaw:8*Math.PI/180,roll:-.75*Math.PI/180};
export function createRoundedPanelShape({THREE,width,height}){
 const x=-width/2;const y=-height/2;const radius=PANEL_SHAPE.cornerRadius;
 const shape=new THREE.Shape();
 shape.moveTo(x+radius,y);shape.lineTo(x+width-radius,y);
 shape.quadraticCurveTo(x+width,y,x+width,y+radius);
 shape.lineTo(x+width,y+height-radius);shape.quadraticCurveTo(x+width,y+height,x+width-radius,y+height);
 shape.lineTo(x+radius,y+height);shape.quadraticCurveTo(x,y+height,x,y+height-radius);
 shape.lineTo(x,y+radius);shape.quadraticCurveTo(x,y,x+radius,y);
 return shape;
}
export function createRoundedPanelGeometry({THREE,layout}){
 const shape=createRoundedPanelShape({THREE,width:layout.width,height:layout.height});
 const face=new THREE.ShapeGeometry(shape,16);
 const positions=face.attributes.position;const uv=face.attributes.uv;
 for(let index=0;index<positions.count;index++)uv.setXY(index,positions.getX(index)/layout.width+.5,positions.getY(index)/layout.height+.5);
 const body=new THREE.ExtrudeGeometry(shape,{depth:PANEL_SHAPE.thickness,steps:1,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2,curveSegments:16});
 return {face,body,outline:new THREE.BufferGeometry().setFromPoints(shape.getPoints(16))};
}
