package edu.citu.tarsiq.material;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import edu.citu.tarsiq.material.dto.EditStudyGuideRequest;
import edu.citu.tarsiq.material.dto.GenerateStudyGuideRequest;
import edu.citu.tarsiq.material.dto.MaterialResponse;
import edu.citu.tarsiq.material.dto.MaterialUploadResponse;
import edu.citu.tarsiq.material.dto.StudyGuideResponse;
import edu.citu.tarsiq.auth.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class MaterialController {

    private final MaterialService materialService;

    @PostMapping(
            value = "/api/rooms/{roomId}/materials",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<MaterialUploadResponse> uploadMaterial(
            @PathVariable Long roomId,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal User user
    ) {
        MaterialUploadResponse response = materialService.uploadMaterial(
                roomId,
                file,
                user.getEmail()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/api/rooms/{roomId}/materials")
    public ResponseEntity<List<MaterialResponse>> getRoomMaterials(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                materialService.getMaterialsByRoom(roomId, user.getEmail())
        );
    }

    @GetMapping("/api/materials/{materialId}/text")
    public ResponseEntity<Map<String, Object>> getMaterialText(
            @PathVariable Long materialId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                materialService.getMaterialText(materialId, user.getEmail())
        );
    }

    @GetMapping("/api/materials/{materialId}/file")
    public ResponseEntity<Resource> getMaterialFile(
            @PathVariable Long materialId,
            @AuthenticationPrincipal User user
    ) {
        MaterialService.LoadedMaterialFile loaded = materialService.loadMaterialFile(
                materialId,
                user.getEmail()
        );
        String contentType = loaded.material().getContentType() != null
                ? loaded.material().getContentType()
                : MediaType.APPLICATION_OCTET_STREAM_VALUE;
        ContentDisposition disposition = ContentDisposition.inline()
                .filename(loaded.material().getOriginalFilename(), StandardCharsets.UTF_8)
                .build();

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .body(loaded.resource());
    }

    @GetMapping("/api/materials")
    public ResponseEntity<List<MaterialResponse>> getMyMaterials(
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                materialService.getMyMaterials(user.getEmail())
        );
    }

    @PostMapping({"/api/rooms/{roomId}/study-guide", "/api/rooms/{roomId}/study-guides"})
    public ResponseEntity<StudyGuideResponse> generateStudyGuide(
            @PathVariable Long roomId,
            @Valid @RequestBody(required = false) GenerateStudyGuideRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                materialService.generateStudyGuide(roomId, request, user.getEmail())
        );
    }

    @GetMapping("/api/rooms/{roomId}/study-guides")
    public ResponseEntity<List<StudyGuideResponse>> getStudyGuidesByRoom(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                materialService.getStudyGuidesByRoom(roomId, user.getEmail())
        );
    }

    @PostMapping("/api/study-guides/{guideId}/ai-edit")
    public ResponseEntity<StudyGuideResponse> editStudyGuideWithAi(
            @PathVariable Long guideId,
            @Valid @RequestBody EditStudyGuideRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                materialService.editStudyGuideWithAi(guideId, request, user.getEmail())
        );
    }

    @DeleteMapping("/api/study-guides/{guideId}")
    public ResponseEntity<Void> deleteStudyGuide(
            @PathVariable Long guideId,
            @AuthenticationPrincipal User user
    ) {
        materialService.deleteStudyGuide(guideId, user.getEmail());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/api/materials/{materialId}")
    public ResponseEntity<Void> deleteMaterial(
            @PathVariable Long materialId,
            @AuthenticationPrincipal User user
    ) {
        materialService.deleteMaterial(materialId, user.getEmail());
        return ResponseEntity.noContent().build();
    }
}
