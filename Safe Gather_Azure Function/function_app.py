import azure.functions as func
import cv2
import base64
import json
import uuid
import os
from azure.ai.vision.imageanalysis import ImageAnalysisClient
from azure.ai.vision.imageanalysis.models import VisualFeatures
from azure.core.credentials import AzureKeyCredential
import numpy as np
from sklearn.cluster import DBSCAN
import tempfile  # This fixes "tempfile" is not defined
from azure.storage.blob import BlobServiceClient, ContentSettings # This fixes the rest
from azure.storage.blob import BlobClient
import imageio_ffmpeg
import subprocess

ffmpeg_bin = imageio_ffmpeg.get_ffmpeg_exe() 

app = func.FunctionApp(http_auth_level=func.AuthLevel.ANONYMOUS)


# Azure credentials (get from Azure Portal → Computer Vision → Keys)
vision_endpoint = os.getenv("VISION_ENDPOINT")
vision_key = os.getenv("VISION_KEY") 
storage_connection = os.getenv("STORAGE_STR")
encryption_scope_name = "videoAnalysisScope" 


# --- INITIALIZE ONLY IF KEYS ARE VALID ---


def create_client():
    
    vision_endpoint = os.getenv("VISION_ENDPOINT")
    vision_key = os.getenv("VISION_KEY") 

    client = None
    if vision_key and vision_endpoint:
        print("Initializing client")
        try:
            client = ImageAnalysisClient(
                endpoint=vision_endpoint, 
                credential=AzureKeyCredential(vision_key)
            )
        except Exception:
            client = None # Keeps the app from crashing during indexing
    return client

def get_storage_connection():
    storage_connection = os.getenv("STORAGE_STR")
    return storage_connection

def get_encryption_scope_name():
    encryption_scope_name = "videoAnalysisScope"
    return encryption_scope_name

def draw_annotations(frame, boxes):
    """
    Draws the persistent bounding boxes on the current frame.
    """
    for box in boxes:
        # Azure Vision 4.0 returns box.x, box.y, box.width, box.height
        top_left = (box.x, box.y)
        bottom_right = (box.x + box.width, box.y + box.height)
        cv2.rectangle(frame, top_left, bottom_right, (0, 0, 255), 2)

def get_clusters(boxes, eps=100, min_samples=2):
    """Groups boxes into clusters based on proximity."""
    if not boxes: return []
    centroids = np.array([[b.x + b.width/2, b.y + b.height/2] for b in boxes])
    
    # eps is the max distance between two points to be in the same cluster
    clustering = DBSCAN(eps=eps, min_samples=min_samples).fit(centroids)
    labels = clustering.labels_
    
    clusters = []
    for label in set(labels):
        if label == -1: continue # Skip noise
        cluster_points = centroids[labels == label]
        clusters.append({
            "count": len(cluster_points),
            "center": cluster_points.mean(axis=0).astype(int)
        })
    return clusters

def draw_heatmap(frame, boxes):
    """Creates a density-based heatmap overlay."""
    # 1. Create accumulation map
    heatmap_acc = np.zeros((frame.shape[0], frame.shape[1]), dtype=np.float32)
    for b in boxes:
        # Draw a 'glow' at each person's center
        cx, cy = int(b.x + b.width/2), int(b.y + b.height/2)
        cv2.circle(heatmap_acc, (cx, cy), 50, 1, -1)
    
    # 2. Smooth and Colorize
    heatmap_acc = cv2.GaussianBlur(heatmap_acc, (51, 51), 0)
    heatmap_norm = cv2.normalize(heatmap_acc, None, 0, 255, cv2.NORM_MINMAX, cv2.CV_8U)
    heatmap_color = cv2.applyColorMap(heatmap_norm, cv2.COLORMAP_JET)
    
    # 3. Blend with original frame
    return cv2.addWeighted(frame, 0.6, heatmap_color, 0.4, 0)

def render_frame(frame, boxes, show_heatmap=False):
    """Handles all drawing logic based on the current mode."""
    display_frame = frame.copy()
    
    if not boxes:
        return display_frame

    if show_heatmap:
        # Create heatmap overlay
        display_frame = draw_heatmap(display_frame, boxes)
        # Add cluster/density info
        clusters = get_clusters(boxes)
        for c in clusters:
            cv2.putText(display_frame, f"Density: {c['count']}", tuple(c['center']), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
    else:
        # Just draw standard boxes
        draw_annotations(display_frame, boxes)
        
    return display_frame

@app.route(route="stream_frame", methods=["POST"])
def stream_frame_api(req: func.HttpRequest) -> func.HttpResponse:
    """Endpoint 1: Receives a single frame, renders it, and returns it + data."""
    client = create_client()
    if client is None:
        return func.HttpResponse(
            "Vision Client not initialized. Check your VISION_KEY in Azure Settings.", 
            status_code=500
        )
    try:
        # 1. Get the image from Angular (sent as binary or multipart)
        file = req.files.get('frame')
        show_heatmap = req.params.get('heatmap') == 'true'

        if not file:
            return func.HttpResponse("No frame received", status_code=400)
       
        # Convert to OpenCV format
        img_array = np.frombuffer(file.read(), np.uint8)
        frame = cv2.imdecode(img_array, cv2.IMREAD_COLOR)

        # 2. Analyze via Azure
        _, buffer = cv2.imencode(".jpg", frame)
        result = client.analyze(
            image_data=buffer.tobytes(),
            visual_features=[
                VisualFeatures.CAPTION, 
                VisualFeatures.OBJECTS, 
                VisualFeatures.PEOPLE
                ]
        )

        # 3. Extract Boxes
        p_boxes = [p.bounding_box for p in result.people.list] if result.people else []
        o_boxes = [obj.bounding_box for obj in result.objects.list if obj.tags[0].name == 'person'] if result.objects else []
        current_boxes = p_boxes + o_boxes

        # 4. Render the edited frame (The "Edited Video" part)
        display_frame = render_frame(frame, current_boxes, show_heatmap)

        # Convert processed frame to Base64 to send back to Angular
        _, processed_buffer = cv2.imencode(".jpg", display_frame)
        base64_image = base64.b64encode(processed_buffer).decode('utf-8')

        # 5. Return JSON with the image and the metadata
        response_payload = {
            "image": f"data:image/jpeg;base64,{base64_image}",
            "count": len(current_boxes),
            "caption": result.caption.text if result.caption else "",
            "objects": [obj.tags[0].name for obj in result.objects.list] if result.objects else []
        }

        return func.HttpResponse(json.dumps(response_payload), mimetype="application/json")

    except Exception as e:
        return func.HttpResponse(f"Error: {str(e)}", status_code=500)

@app.route(route="analyze", methods=["POST"])
def video_upload_api(req: func.HttpRequest) -> func.HttpResponse:
    """Endpoint 1: Receives video, processes it, and stores it."""
  
    temp_in = tempfile.NamedTemporaryFile(delete=False, suffix='.mp4')
    print("Creating client")
    client = create_client()
    if client is None:
        return func.HttpResponse(
            "Vision Client not initialized. Check your VISION_KEY in Azure Settings.", 
            status_code=500
        )
    print("Reading video for analysis")
    # try:
    #     req_body = req.get_json()
    #     video_url = req_body.get('videoUrl')
    #     # print(video_url)
    # except ValueError:
    #     return func.HttpResponse("Invalid JSON body", status_code=400)

    # if not video_url:
    #     return func.HttpResponse("No 'videoUrl' provided in request body", status_code=400)

    # file = req.files.get('videoURL')
    session_id = req.params.get('sessionId', 'default')
    print("Starting analysis")
    storage_connection = get_storage_connection()
    blob_client = BlobClient.from_connection_string(storage_connection, "kumbh", f"{session_id}.mp4")

    temp_in = tempfile.NamedTemporaryFile(delete=False, suffix='.mp4')
    with open(temp_in.name, "wb") as f:
        download_stream = blob_client.download_blob()
        f.write(download_stream.readall())
    temp_in.close() # Close to release the lock
    
    # 2. Create a TRULY unique output path using a UUID
    # This prevents different requests from clashing on the same filename
    unique_id = str(uuid.uuid4())[:8] # Just a short unique string
    # temp_in = None
    temp_out_path = os.path.join(tempfile.gettempdir(), f"{session_id}_{unique_id}_raw.mp4")
    temp_out_h264_path = os.path.join(tempfile.gettempdir(), f"{session_id}_{unique_id}_h264.mp4")

    # temp_in = tempfile.NamedTemporaryFile(delete=False, suffix='.mp4')
    print("Video Setup")
    # Video Setup
    cap = cv2.VideoCapture(temp_in.name)
    if not cap.isOpened():
        return func.HttpResponse("Could not open video from URL. Check if it's publicly accessible or has a SAS token.", status_code=500)

    fps = cap.get(cv2.CAP_PROP_FPS)
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    print(f"Video Dimensions: {width}x{height}, FPS: {fps}")
    out = cv2.VideoWriter(temp_out_path, fourcc, fps, (width, height))
    if not out.isOpened():
        print("MSMF failed, trying MJPG tag...")
        fourcc = cv2.VideoWriter_fourcc(*'MJPG')
        out = cv2.VideoWriter(temp_out_path, fourcc, fps, (width, height))

    if not out.isOpened():
        print("Failed to write the video")
        return func.HttpResponse("Error: OpenCV VideoWriter failed to initialize. Check codecs.", status_code=500)


    # analysis_results = []
    current_boxes = []
    last_analysis_time = 0
    analysis_interval = 3.0 # 1 second interval to save costs

    total_people_detected = 0
    frames_processed = 0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    prev_gray = None
    flow_magnitudes = []
    flow_variances = []
    direction_conflict_scores = []
    print(f"Total frames in video: {total_frames}") 
    try:
        cap.set(cv2.CAP_PROP_POS_FRAMES, 0) 
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                print("End of video reached or cannot read frame.") 
                break

            current_video_time = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0

            if current_video_time - last_analysis_time >= analysis_interval:
                _, buffer = cv2.imencode(".jpg", frame)

                # print("Analysing footage")
                result = client.analyze(image_data=buffer.tobytes(), 
                                        visual_features=[VisualFeatures.PEOPLE, VisualFeatures.OBJECTS])

                # Compute Optical Flow Per Frame
                gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

                if prev_gray is not None:
                    flow = cv2.calcOpticalFlowFarneback(
                        prev_gray,
                        gray,
                        None,
                        0.5,   # pyramid scale
                        3,     # pyramid levels
                        15,    # window size
                        3,     # iterations
                        5,     # poly_n
                        1.2,   # poly_sigma
                        0
                    )

                    # flow[...,0] = x velocity
                    # flow[...,1] = y velocity

                    magnitude, angle = cv2.cartToPolar(flow[...,0], flow[...,1],angleInDegrees=True)

                    motion_threshold = 1.0
                    valid_motion = magnitude > motion_threshold

                    valid_angles = angle[valid_motion]

                    bins = 8   # 45° segments
                    hist, _ = np.histogram(valid_angles, bins=bins, range=(0,360))
                    
                    top_two = np.sort(hist)[-2:]

                    direction_conflict_score = min(top_two) / max(top_two) if max(top_two) > 0 else 0
                    avg_flow = np.mean(magnitude)
                    flow_variance = np.var(magnitude)

                    flow_magnitudes.append(avg_flow)
                    flow_variances.append(flow_variance)
                    direction_conflict_scores.append(direction_conflict_score)

                prev_gray = gray
                            
                current_boxes = [p.bounding_box for p in result.people.list] if result.people else []
                total_people_detected += len(current_boxes)
                frames_processed += 1

                last_analysis_time = current_video_time
                print(f"Detected {len(current_boxes)} people at {current_video_time}s")

            processed_frame = render_frame(frame, current_boxes, show_heatmap=True)
            # out.write(processed_frame)
            if processed_frame is not None:
                out.write(processed_frame)
            else:
                print("Warning: render_frame returned None!")

        
        cap.release()
        out.release()

         # ─── Step 2: Re-encode to H.264 with ffmpeg for browser compatibility ───
        result = subprocess.run(
            [
                ffmpeg_bin, "-y",
                "-i", temp_out_path,
                "-vcodec", "libx264",
                "-acodec", "aac",
                "-movflags", "faststart",
                "-preset", "fast",
                "-crf", "23",
                temp_out_h264_path
            ],
            capture_output=True,
            text=True
        )

        # print(f"ffmpeg stdout: {result.stdout}")
        # print(f"ffmpeg stderr: {result.stderr}")
        # print(f"ffmpeg exit code: {result.returncode}")
        # Calculate Data Analytics object
        print("Calculating average count: ",total_people_detected, frames_processed)
        avg_count = total_people_detected / max(frames_processed, 1)

        avg_flow_magnitude = float(np.mean(flow_magnitudes)) if flow_magnitudes else 0
        avg_turbulence = float(np.mean(flow_variances)) if flow_variances else 0
        crowd_pressure = avg_count * avg_turbulence
        avg_direction_conflict_score = float(np.mean(direction_conflict_scores)) if direction_conflict_scores else 0

        analytics_data = {
            "region": req.params.get('region', 'Gate_A'),
            "density": int(avg_count),
            "flow_magnitude": round(avg_flow_magnitude, 3), # Derived logic
            "turbulence": round(avg_turbulence, 3),
            "crowd_pressure": round(crowd_pressure, 3),
            "direction_conflict": round(avg_direction_conflict_score, 3),
            "anomaly_score": 0.23 if avg_count < 100 else 0.85
        }

        # Upload Processed Video & JSON Data to Blob
        storage_connection = get_storage_connection()
        blob_service = BlobServiceClient.from_connection_string(storage_connection)
        
        # Upload Video
        video_blob = blob_service.get_blob_client(container="kumbh-footage", blob=f"{session_id}.mp4")
        encryption_scope_name = get_encryption_scope_name()

        with open(temp_out_h264_path, "rb") as data:
            video_blob.upload_blob(
                data, overwrite=True, 
                content_settings=ContentSettings(content_type='video/mp4'),
                encryption_scope=encryption_scope_name
            )

        # Upload Metadata (The "Analysed Details")
        data_blob = blob_service.get_blob_client(container="kumbh-metadata", blob=f"{session_id}.json")
        data_blob.upload_blob(json.dumps(analytics_data), overwrite=True)

        return func.HttpResponse(
            json.dumps({"sessionId": session_id, "status": "Complete"}), 
            status_code=200,
            mimetype="application/json"
        )
    
    except Exception as e:
        print(f"Processing Error: {str(e)}")
        return func.HttpResponse(f"Processing Error: {str(e)}", status_code=500)

    finally:
        # 6. Cleanup: Release everything and delete temp files
        if 'cap' in locals(): cap.release()
        if 'out' in locals(): out.release()        

        for path in [temp_out_path, temp_in.name]:
            if os.path.exists(path):
                try:
                    os.remove(path)
                except Exception as e:
                    print(f"Cleanup error for {path}: {e}")

@app.route(route="results/{sessionId}", methods=["GET"])
def get_results_api(req: func.HttpRequest) -> func.HttpResponse:
    """Endpoint 3: Sends back the analyzed details and video URL."""
    print("Creating client")
    client = create_client()
    if client is None:
        return func.HttpResponse(
            "Vision Client not initialized. Check your VISION_KEY in Azure Settings.", 
            status_code=500
        )
    
    session_id = req.route_params.get('sessionId')
    storage_connection = get_storage_connection()
    blob_service = BlobServiceClient.from_connection_string(storage_connection)
    
    video_url = f"https://{blob_service.account_name}.blob.core.windows.net/kumbh-footage/{session_id}.mp4"
    
    try:
        # Fetch Metadata
        data_blob = blob_service.get_blob_client(container="kumbh-metadata", blob=f"{session_id}.json")
        analysis_data = json.loads(data_blob.download_blob().readall())

        return func.HttpResponse(json.dumps({
            "videoUrl": video_url,
            "details": analysis_data
        }), mimetype="application/json")
    except Exception as e:
         return func.HttpResponse(f"Results not found: {str(e)}", status_code=404)



